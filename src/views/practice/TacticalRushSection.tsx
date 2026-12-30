import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  ArrowRight,
  Play,
  RotateCcw,
  SkipForward,
} from 'lucide-react';
import { CapturedMaterialStrip } from '@/components/CapturedMaterialStrip';
import { GameIcon, type GameIconName, SideColorChip } from '@/components/GameIcon';
import { HumanCoachHeader } from '@/components/HumanCoachHeader';
import { InteractiveBoard, type SolvedCelebration } from '@/components/InteractiveBoard';
import { RatingTrophyIcon } from '@/components/ProfileStatIcons';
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
  onPlayPositionVsBot: (params: {
    fen: string;
    labelVi: string;
    playerColor: 'w' | 'b';
  }) => void;
  onOpenLeaderboard?: () => void;
}

function buildProgressiveRunQueue(all: TacticalPuzzleItem[]): TacticalPuzzleItem[] {
  const sorted = [...all].sort((a, b) => a.difficultyElo - b.difficultyElo);
  // Shuffle within 5 Elo bands so every run feels fresh while ramping smoothly from 400 -> 1850 Elo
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
  } = useApp();

  const [mode, setMode] = useState<PuzzleRunMode>('blitz_3m');
  const [selectedMotif, setSelectedMotif] = useState<TacticalMotifCategory | 'all'>('all');
  const [runStatus, setRunStatus] = useState<'idle' | 'active' | 'finished'>('idle');
  const [reviewingMissedOnly, setReviewingMissedOnly] = useState<boolean>(false);

  const [queue, setQueue] = useState<TacticalPuzzleItem[]>(() =>
    buildProgressiveRunQueue(TACTICAL_PUZZLES),
  );
  const [cursor, setCursor] = useState<number>(0);
  const [boardFen, setBoardFen] = useState<string>(
    TACTICAL_PUZZLES[0]?.fen ?? new Chess().fen(),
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
    'Chọn Đua Tốc Độ 3 Phút, Sinh Tồn 3 Mạng hoặc Luyện Theo Chủ Đề để rèn nhãn quan chiến thuật sắc bén mỗi ngày!',
  );
  const [hoveredSquare, setHoveredSquare] = useState<string | null>(null);

  const stepTimerRef = useRef<number | null>(null);
  const scoreRef = useRef<number>(0);
  scoreRef.current = score;

  const runTokenRef = useRef<{ mode: PuzzleRunMode; token: string; issuedAtMs: number } | null>(null);
  const runTokenPromiseRef = useRef<Promise<{ token: string; issuedAtMs: number } | null> | null>(null);
  const activeStepMovesRef = useRef<string[]>([]);
  const solvedProofsRef = useRef<PuzzleSolveProofItem[]>([]);
  const submittedTokensRef = useRef<Set<string>>(new Set());
  const failedOrHintedCurrentRef = useRef<boolean>(false);

  const requestFreshRunTicket = useCallback((targetMode: PuzzleRunMode) => {
    runTokenRef.current = null;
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
        // Non-blocking: local practice progress remains intact if offline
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
            `Hết 3 phút thi đấu! Bạn giải chính xác ${scoreRef.current} thế cờ chiến thuật.`,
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
    playMoveSound('gameStart');
    loadPuzzleIntoBoard(safePool[0], targetMode === 'themed');
  };

  const advanceToNextPuzzle = useCallback(
    (currentQueue: TacticalPuzzleItem[], currentIdx: number, currentMode: PuzzleRunMode) => {
      const nextIdx = currentIdx + 1;
      if (nextIdx >= currentQueue.length) {
        if (currentMode === 'themed') {
          const wrapped = 0;
          setCursor(wrapped);
          loadPuzzleIntoBoard(currentQueue[wrapped], true);
        } else {
          finishTimedOrSurvivalRun(
            scoreRef.current,
            currentMode,
            `Tuyệt đỉnh! Bạn đã quét sạch toàn bộ ngân hàng ${currentQueue.length} thế cờ với ${scoreRef.current} điểm!`,
          );
        }
        return;
      }
      setCursor(nextIdx);
      loadPuzzleIntoBoard(currentQueue[nextIdx], currentMode === 'themed');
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
      (sol) => sol.toLowerCase() === uci.toLowerCase() || (sol.length === 4 && sol === `${from}${to}`),
    );

    if (!isCorrect) {
      playMoveSound('wrong');
      setStreak(0);

      if (mode === 'themed') {
        failedOrHintedCurrentRef.current = true;
        const retryMsg =
          'Chưa phải đòn sắc bén nhất! Hãy bấm nút "Gợi ý" để xem quân chủ lực cần sử dụng nhé.';
        setCoachMsg(retryMsg);
        if (!reviewingMissedOnly) {
          setMissedPuzzles((prev) =>
            prev.some((x) => x.id === activePuzzle.id) ? prev : [...prev, activePuzzle],
          );
        }
        return;
      }

      // Blitz or Survival wrong move: reveal answer arrow briefly & deduct life
      setPuzzleDoneState('failed');
      setHintLevel(2);
      setMissedPuzzles((prev) =>
        prev.some((x) => x.id === activePuzzle.id) ? prev : [...prev, activePuzzle],
      );
      const nextLives = livesLeft - 1;
      setLivesLeft(nextLives);
      setCoachMsg(`Sai mất rồi! Đáp án chuẩn: ${activePuzzle.explanationVi}`);

      if (mode === 'survival_3' && nextLives <= 0) {
        stepTimerRef.current = window.setTimeout(() => {
          finishTimedOrSurvivalRun(
            scoreRef.current,
            'survival_3',
            `Kết thúc lượt Sinh Tồn! Bạn vượt qua ${scoreRef.current} thế cờ chiến thuật.`,
          );
        }, 700);
        return;
      }

      stepTimerRef.current = window.setTimeout(() => {
        advanceToNextPuzzle(queue, cursor, mode);
      }, 650);
      return;
    }

    // Correct move! Apply it on the board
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

    // Check if there is a 2nd forcing move after opponent reply
    if (
      phaseStep === 1 &&
      activePuzzle.opponentReplyUci &&
      activePuzzle.secondSolutionUci &&
      activePuzzle.secondSolutionUci.length > 0
    ) {
      playMoveSound('move');
      setCoachMsg('Nước đầu chính xác! Đối phương vừa chống đỡ — hãy tung đòn kết liễu tiếp theo!');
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

    // Puzzle completely solved!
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

    if (!reviewingMissedOnly) {
      if (mode === 'themed') {
        if (!failedOrHintedCurrentRef.current && hintLevel === 0) {
          void submitVerifiedProofs('themed', [completedProof], true);
        }
      } else if (!solvedProofsRef.current.some((x) => x.puzzleId === completedProof.puzzleId)) {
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

  return (
    <div className="flex flex-col items-center justify-center gap-5 lg:flex-row lg:items-stretch stage-layout-bars">
      {/* Left: Tactical Board */}
      <div className="flex flex-col items-center">
        <div className="mb-1.5 flex w-full items-center justify-between gap-2 pl-2 text-xs font-bold text-[#EBEBEB]">
          <div className="flex items-center gap-2">
            {activePuzzle && (
              <>
                <span
                  className="rounded px-2 py-0.5 text-[11px] font-extrabold"
                  style={{
                    backgroundColor: `${TACTICAL_MOTIF_META[activePuzzle.motif].accentHex}24`,
                    color: TACTICAL_MOTIF_META[activePuzzle.motif].accentHex,
                  }}
                >
                  {activePuzzle.motifLabelVi}
                </span>
                <span className="font-mono text-[11px] text-[#F5C563]">
                  ~{activePuzzle.difficultyElo} Elo
                </span>
                <span className="hidden sm:inline truncate text-[#C8C6C1]">
                  · {activePuzzle.titleVi}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            {streak >= 2 && runStatus === 'active' && (
              <span
                data-testid="puzzle-combo-badge"
                className="inline-flex items-center gap-1 rounded-full border border-[#FFA459]/45 bg-[#2A1C13] px-2.5 py-0.5 font-mono text-[11px] font-black text-white shadow"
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

        <InteractiveBoard
          fen={boardFen}
          orientation={orientation}
          interactive={runStatus === 'active' && puzzleDoneState === 'playing'}
          lastMoveUci={lastMoveUci}
          arrows={boardArrows}
          hintPieceSquare={hintPieceSquare}
          highlightedSquares={hoveredSquare ? [hoveredSquare] : []}
          solvedCelebration={celebration}
          onAttemptMove={handleBoardAttemptMove}
          useViewportSizing
        />

        <div className="mt-1.5 flex w-full items-center justify-between pl-2 text-xs font-bold text-[#EBEBEB]">
          <span className="inline-flex items-center gap-1.5">
            <span>Lượt đi:</span>
            <strong className="inline-flex items-center gap-1.5 text-[#81B64C]">
              <SideColorChip side={activePuzzle?.sideToMove === 'b' ? 'b' : 'w'} />
              <span>
                {activePuzzle?.sideToMove === 'b' ? 'Quân Đen đi' : 'Quân Trắng đi'}
              </span>
            </strong>
          </span>
          {activePuzzle && (
            <button
              type="button"
              onClick={() =>
                onPlayPositionVsBot({
                  fen: activePuzzle.fen,
                  labelVi: `Bài chiến thuật · ${activePuzzle.titleVi}`,
                  playerColor: activePuzzle.sideToMove,
                })
              }
              className="inline-flex items-center gap-1.5 rounded border border-[#3B3936] bg-[#262421] px-2.5 py-1 text-[11px] font-bold text-[#D4D2CE] hover:border-[#81B64C] hover:text-white"
            >
              <GameIcon name="crossed-swords" className="h-3.5 w-3.5 text-[#81B64C]" />
              Đánh thế cờ này với Bot
            </button>
          )}
        </div>
      </div>

      {/* Right: Arena HUD & Mode Controls */}
      <div className="flex shrink-0 flex-col rounded-xl border border-[#3B3936] bg-[#262421] shadow-2xl chess-panel-height chess-side-panel lg:my-8 overflow-visible">
        <div className="flex items-center justify-between gap-2 rounded-t-xl border-b border-[#1E1D1A] bg-[#21201D] px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-white">
            <GameIcon name="power-lightning" className="h-4 w-4 text-[#F5C563]" />
            <span>Đấu Trường Chiến Thuật ({TACTICAL_PUZZLES.length} bài)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#34322F] bg-[#181715] px-2 py-0.5 font-mono text-[11px] font-bold text-[#F5C563]">
              <span>PB:</span>
              <span className="inline-flex items-center gap-0.5">
                <GameIcon name="power-lightning" className="h-3 w-3 text-[#F5C563]" />
                {user?.puzzleBestBlitz ?? 0}
              </span>
              <span className="text-[#5C5954]">·</span>
              <span className="inline-flex items-center gap-0.5 text-[#FF8A7A]">
                <GameIcon name="hearts" className="h-3 w-3 text-[#FA412D]" />
                {user?.puzzleBestSurvival ?? 0}
              </span>
            </span>
            {onOpenLeaderboard && (
              <button
                type="button"
                data-testid="tactical-open-leaderboard-btn"
                onClick={async () => {
                  if (runStatus === 'active' && mode !== 'themed' && solvedProofsRef.current.length > 0) {
                    const pending = [...solvedProofsRef.current];
                    solvedProofsRef.current = [];
                    clearStepTimer();
                    setRunStatus('finished');
                    await submitVerifiedProofs(mode, pending, false);
                  }
                  onOpenLeaderboard();
                }}
                title="Xem Bảng Xếp Hạng Ngày / Tháng / Tổng"
                className="inline-flex items-center gap-1 rounded-md border border-[#3B3936] bg-[#181715] px-2 py-0.5 text-[11px] font-extrabold text-[#EBEBEB] transition hover:border-[#81B64C] hover:text-white"
              >
                <RatingTrophyIcon className="h-3 w-3 text-[#F5C563]" />
                <span>BXH</span>
              </button>
            )}
          </div>
        </div>

        <div className="relative z-30 border-b border-[#1E1D1A] bg-[#262421] px-3.5 py-2.5 overflow-visible">
          <HumanCoachHeader
            messageVi={coachMsg}
            turnLabel={
              runStatus === 'active'
                ? reviewingMissedOnly
                  ? `Ôn tập câu sai · Câu ${cursor + 1}/${queue.length}`
                  : `Câu ${cursor + 1} · ${activePuzzle?.motifLabelVi ?? 'Chiến thuật'}`
                : undefined
            }
            turnColor={activePuzzle?.sideToMove ?? 'w'}
            mood={
              puzzleDoneState === 'solved'
                ? 'celebrate'
                : puzzleDoneState === 'failed'
                  ? 'warning'
                  : 'thinking'
            }
            onHoverSquare={setHoveredSquare}
          />
        </div>

        <div className="flex flex-1 flex-col gap-3 p-3.5 min-h-0 overflow-y-auto">
          {/* 3 Run Modes */}
          <div className="flex items-stretch gap-1.5 shrink-0">
            {(
              [
                {
                  id: 'blitz_3m' as const,
                  label: 'Blitz 3 Phút',
                  icon: 'power-lightning' as GameIconName,
                  iconClass: 'text-[#F5C563]',
                },
                {
                  id: 'survival_3' as const,
                  label: 'Sinh Tồn 3 Mạng',
                  icon: 'hearts' as GameIconName,
                  iconClass: 'text-[#FA412D]',
                },
                {
                  id: 'themed' as const,
                  label: 'Theo Chủ Đề',
                  icon: 'bullseye' as GameIconName,
                  iconClass: 'text-[#81B64C]',
                },
              ]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                data-testid={`puzzle-mode-${m.id}`}
                onClick={() => {
                  setMode(m.id);
                  if (m.id === 'themed') {
                    startRun('themed', selectedMotif);
                  } else {
                    clearStepTimer();
                    setRunStatus('idle');
                  }
                }}
                className={`flex-1 inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[10.5px] font-extrabold whitespace-nowrap transition ${
                  mode === m.id
                    ? 'border-[#81B64C] bg-[#81B64C]/25 text-white shadow-sm'
                    : 'border-[#3B3936] bg-[#21201D] text-[#A7A6A2] hover:text-white'
                }`}
              >
                <GameIcon name={m.icon} className={`h-3.5 w-3.5 shrink-0 ${m.iconClass}`} />
                <span>{m.label}</span>
              </button>
            ))}
          </div>

          {/* Live Score / Clock / Hearts Strip */}
          <div className="grid grid-cols-3 gap-2 text-center shrink-0">
            <div className="rounded-xl border border-[#3B3936] bg-[#21201D] p-2.5">
              <div className="text-[10px] font-bold uppercase text-[#8E8C88]">Điểm giải đúng</div>
              <div
                data-testid="puzzle-score-value"
                className="mt-0.5 font-mono text-2xl font-black text-[#81B64C]"
              >
                {score}
              </div>
            </div>

            {mode === 'blitz_3m' ? (
              <div className="rounded-xl border border-[#3B3936] bg-[#21201D] p-2.5">
                <div className="text-[10px] font-bold uppercase text-[#8E8C88]">Đồng hồ</div>
                <div
                  className={`mt-0.5 inline-flex items-center gap-1.5 font-mono text-xl font-black ${
                    secondsLeft <= 15 && runStatus === 'active'
                      ? 'animate-pulse text-[#FA412D]'
                      : 'text-white'
                  }`}
                >
                  <GameIcon name="stopwatch" className="h-4 w-4 text-[#F5C563]" />
                  {formatSecMmSs(secondsLeft)}
                </div>
              </div>
            ) : mode === 'survival_3' ? (
              <div className="rounded-xl border border-[#3B3936] bg-[#21201D] p-2.5">
                <div className="text-[10px] font-bold uppercase text-[#8E8C88]">Mạng còn lại</div>
                <div className="mt-1.5 flex items-center justify-center gap-1.5">
                  {[0, 1, 2].map((idx) => (
                    <GameIcon
                      key={idx}
                      name="hearts"
                      className={`h-4 w-4 transition-colors ${
                        idx < livesLeft ? 'text-[#FA412D]' : 'text-[#4A4743]'
                      }`}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[#3B3936] bg-[#21201D] p-2.5">
                <div className="text-[10px] font-bold uppercase text-[#8E8C88]">Bài hiện tại</div>
                <div className="mt-0.5 font-mono text-xl font-black text-white">
                  {cursor + 1}/{queue.length}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-[#3B3936] bg-[#21201D] p-2.5">
              <div className="text-[10px] font-bold uppercase text-[#8E8C88]">Chuỗi cao nhất</div>
              <div className="mt-0.5 font-mono text-2xl font-black text-[#F5C563]">
                x{bestStreakInRun}
              </div>
            </div>
          </div>

          {/* Motif Filter Pills in Themed Mode */}
          {mode === 'themed' && (
            <div className="space-y-1.5 shrink-0">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#8E8C88]">
                Chọn đòn chiến thuật muốn rèn sâu
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMotif('all');
                    startRun('themed', 'all');
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                    selectedMotif === 'all'
                      ? 'border-[#81B64C] bg-[#81B64C]/20 text-white'
                      : 'border-[#3B3936] bg-[#21201D] text-[#A7A6A2]'
                  }`}
                >
                  Tất cả ({TACTICAL_PUZZLES.length})
                </button>
                {(Object.keys(TACTICAL_MOTIF_META) as TacticalMotifCategory[]).map((mKey) => {
                  const meta = TACTICAL_MOTIF_META[mKey];
                  const active = selectedMotif === mKey;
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
                          ? 'bg-[#302E2B] text-white'
                          : 'border-[#3B3936] bg-[#21201D] text-[#A7A6A2] hover:text-white'
                      }`}
                      style={active ? { borderColor: meta.accentHex } : undefined}
                    >
                      {meta.labelVi}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Idle / Finished / Active Contextual Panel */}
          {runStatus === 'idle' && (
            <div className="rounded-xl border border-[#3B3936] bg-[#21201D] p-4 text-center space-y-3">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#F5C563]/35 bg-gradient-to-b from-[#352D1E] to-[#241F17] shadow-[0_6px_20px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(245,197,99,0.2)]">
                <GameIcon
                  name="trophy-cup"
                  className="h-9 w-9 text-[#F5C563] drop-shadow-[0_2px_8px_rgba(245,197,99,0.35)]"
                />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-extrabold text-white">
                  {mode === 'blitz_3m'
                    ? 'Thử Thách Đua Tốc Độ 3 Phút'
                    : 'Thử Thách Sinh Tồn 3 Mạng (+1 Quyền Bỏ Qua)'}
                </h4>
                <p className="text-xs leading-relaxed text-[#A7A6A2]">
                  {mode === 'blitz_3m'
                    ? 'Giải càng nhiều đòn chiến thuật càng tốt trong 180 giây. Độ khó tự động tăng dần từ 400 tới 1850 Elo!'
                    : 'Không giới hạn thời gian suy nghĩ! Bạn có 3 mạng và 1 quyền Bỏ qua cứu nguy để leo tháp chiến thuật cao nhất.'}
                </p>
              </div>
              <button
                type="button"
                data-testid="start-puzzle-rush-btn"
                onClick={() => startRun(mode)}
                className="btn-chess-primary w-full py-2.5 text-sm"
              >
                <Play className="h-4 w-4 fill-current" />
                Bắt đầu ngay!
              </button>
            </div>
          )}

          {runStatus === 'finished' && (
            <div
              data-testid="puzzle-run-summary"
              className="rounded-xl border border-[#81B64C]/60 bg-[#81B64C]/15 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-black text-white">
                  <GameIcon name="laurel-crown" className="h-5 w-5 text-[#F5C563]" />
                  Tổng kết: {score} điểm · Combo x{bestStreakInRun}
                </span>
                <span className="rounded bg-[#81B64C]/25 px-2 py-0.5 font-mono text-xs font-extrabold text-[#B8E68B]">
                  +{score > 0 ? Math.min(35, Math.max(5, score * 3)) : 0} XP
                </span>
              </div>

              {missedPuzzles.length > 0 && (
                <button
                  type="button"
                  data-testid="retry-missed-puzzles-btn"
                  onClick={() => startRun('themed', 'all', missedPuzzles)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#F5C563]/60 bg-[#2E2618] px-3 py-2 text-xs font-extrabold text-[#FFE29A] transition hover:border-[#F5C563] hover:text-white"
                >
                  <GameIcon name="anticlockwise-rotation" className="h-3.5 w-3.5 text-[#F5C563]" />
                  <span>Giải lại ngay {missedPuzzles.length} câu vừa sai (có gợi ý 2 bước)</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => startRun(mode)}
                className="btn-chess-primary w-full py-2 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Chơi lượt mới phá kỷ lục
              </button>

              {onOpenLeaderboard && (
                <button
                  type="button"
                  data-testid="summary-open-leaderboard-btn"
                  onClick={onOpenLeaderboard}
                  className="btn-chess-secondary w-full py-2 text-xs text-[#F5C563]"
                >
                  <RatingTrophyIcon className="h-3.5 w-3.5 text-[#F5C563]" />
                  <span>Xem Bảng Xếp Hạng Ngày / Tháng / Tổng</span>
                </button>
              )}
            </div>
          )}

          {runStatus === 'active' && mode === 'survival_3' && skipAvailable && (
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
              Dùng 1 Quyền Bỏ Qua Cứu Nguy (không mất mạng)
            </button>
          )}

          {runStatus === 'active' && mode === 'themed' && activePuzzle && (
            <div className="space-y-2 pt-1">
              {puzzleDoneState === 'playing' ? (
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
                  className="btn-chess-secondary w-full py-2 text-xs text-[#BAE6FD]"
                >
                  <GameIcon name="light-bulb" className="h-3.5 w-3.5 text-[#F5C563]" />
                  {hintLevel === 0
                    ? 'Gợi ý bước 1 (Khoanh quân cần đi)'
                    : 'Gợi ý bước 2 (Hiện mũi tên & lời giải)'}
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="themed-next-puzzle-btn"
                  onClick={() => advanceToNextPuzzle(queue, cursor, 'themed')}
                  className="btn-chess-primary w-full py-2 text-xs"
                >
                  Bài chiến thuật tiếp theo
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 rounded-b-xl border-t border-[#1E1D1A] bg-[#21201D] px-4 py-2.5 text-[11px] text-[#8E8C88]">
          <span className="inline-flex items-center gap-1.5">
            <GameIcon name="bullseye" className="h-3.5 w-3.5 text-[#81B64C]" />
            7 nhóm đòn chiến thuật chuẩn hóa tiếng Việt
          </span>
          {runStatus === 'active' && mode !== 'themed' && (
            <button
              type="button"
              onClick={() =>
                finishTimedOrSurvivalRun(
                  score,
                  mode,
                  `Đã dừng lượt thi đấu sớm với ${score} câu giải đúng.`,
                )
              }
              className="font-bold text-[#E5A9A4] underline hover:text-white"
            >
              Kết thúc lượt
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
