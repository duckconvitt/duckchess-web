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
import {
  apiCheckPracticePuzzleMove,
  apiPlayPuzzleMove,
  apiStartPuzzleRun,
} from '@/services/duckchessApi';
import type {
  BoardArrowAnnotation,
  PuzzleRunMode,
  ServerDealtPuzzlePrompt,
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

interface ActiveCompetitiveRunState {
  runId: string;
  runToken: string;
  mode: 'blitz_3m' | 'survival_3';
  finished: boolean;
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

function extractHintSquareFromText(hintPieceVi?: string): string | null {
  if (!hintPieceVi) return null;
  const m = /\[([a-h][1-8])\]/i.exec(hintPieceVi);
  return m ? m[1].toLowerCase() : null;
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
  const [isStartingRun, setIsStartingRun] = useState<boolean>(false);
  const [runStartError, setRunStartError] = useState<string | null>(null);

  const [queue, setQueue] = useState<TacticalPuzzleItem[]>(initialQueue);
  const [cursor, setCursor] = useState<number>(0);
  const [dealtPuzzle, setDealtPuzzle] = useState<ServerDealtPuzzlePrompt | null>(null);
  const [boardFen, setBoardFen] = useState<string>(
    initialQueue[0]?.fen ?? TACTICAL_PUZZLES[0]?.fen ?? new Chess().fen(),
  );
  const [phaseStep, setPhaseStep] = useState<1 | 2>(1);
  const [lastMoveUci, setLastMoveUci] = useState<string | null>(null);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [revealedSolutionUci, setRevealedSolutionUci] = useState<string | null>(null);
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

  const activeRunRef = useRef<ActiveCompetitiveRunState | null>(null);
  const isSubmittingMoveRef = useRef<boolean>(false);

  const clearStepTimer = useCallback(() => {
    if (stepTimerRef.current !== null) {
      window.clearTimeout(stepTimerRef.current);
      stepTimerRef.current = null;
    }
  }, []);

  const finalizeActiveRankedRunOnServer = useCallback(async () => {
    const cur = activeRunRef.current;
    if (!cur || cur.finished) return null;
    cur.finished = true;
    if (!cur.runId) return null;
    try {
      return await apiPlayPuzzleMove({ runId: cur.runId, action: 'finish' });
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearStepTimer();
      void finalizeActiveRankedRunOnServer();
    };
  }, [clearStepTimer, finalizeActiveRankedRunOnServer]);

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

  const activeThemedPuzzle: TacticalPuzzleItem | null =
    mode === 'themed' ? (queue[cursor] ?? null) : null;
  const activePrompt: TacticalPuzzleItem | ServerDealtPuzzlePrompt | null =
    mode === 'themed' ? activeThemedPuzzle : dealtPuzzle;

  const loadThemedPuzzleIntoBoard = useCallback(
    (p: TacticalPuzzleItem | undefined, announce = false) => {
      if (!p) return;
      clearStepTimer();
      isSubmittingMoveRef.current = false;
      setBoardFen(p.fen);
      setPhaseStep(1);
      setLastMoveUci(null);
      setHintLevel(0);
      setRevealedSolutionUci(null);
      setPuzzleDoneState('playing');
      setCelebration(null);
      setCoachMsg(p.promptVi);
      if (announce) {
        speakCoach(p.promptVi);
      }
    },
    [clearStepTimer, speakCoach],
  );

  const loadServerPuzzleIntoBoard = useCallback(
    (p: ServerDealtPuzzlePrompt | null | undefined, announce = false) => {
      if (!p) return;
      clearStepTimer();
      isSubmittingMoveRef.current = false;
      setDealtPuzzle(p);
      setBoardFen(p.fen);
      setPhaseStep(1);
      setLastMoveUci(null);
      setHintLevel(0);
      setRevealedSolutionUci(null);
      setPuzzleDoneState('playing');
      setCelebration(null);
      setCoachMsg(p.promptVi);
      if (announce) {
        speakCoach(p.promptVi);
      }
    },
    [clearStepTimer, speakCoach],
  );

  const finishCompetitiveRun = useCallback(
    (
      finalScore: number,
      runMode: 'blitz_3m' | 'survival_3',
      reasonVi: string,
      notifyServerFinish: boolean,
    ) => {
      clearStepTimer();
      isSubmittingMoveRef.current = false;
      setScore(finalScore);
      scoreRef.current = finalScore;
      setRunStatus('finished');
      playMoveSound('victory');
      setCoachMsg(reasonVi);

      if (notifyServerFinish) {
        void finalizeActiveRankedRunOnServer().then((res) => {
          if (res && typeof res.score === 'number') {
            setScore(res.score);
            scoreRef.current = res.score;
          }
        });
      } else if (activeRunRef.current) {
        activeRunRef.current.finished = true;
      }

      recordPracticeSession({
        mode: runMode,
        score: finalScore,
        puzzlesSolved: finalScore,
      });
    },
    [clearStepTimer, finalizeActiveRankedRunOnServer, recordPracticeSession],
  );

  // Blitz 3:00 countdown timer
  useEffect(() => {
    if (mode !== 'blitz_3m' || runStatus !== 'active') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          finishCompetitiveRun(
            scoreRef.current,
            'blitz_3m',
            `Hết 3 phút! Bạn giải đúng ${scoreRef.current} thế cờ.`,
            true,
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
  }, [finishCompetitiveRun, mode, runStatus]);

  const startRun = async (
    targetMode: PuzzleRunMode = mode,
    motifFilter: TacticalMotifCategory | 'all' = selectedMotif,
    customList?: TacticalPuzzleItem[],
    announceFirst = false,
  ) => {
    if (isStartingRun) return;
    clearStepTimer();
    stopSpeech();
    isSubmittingMoveRef.current = false;
    setRunStartError(null);

    if (activeRunRef.current && !activeRunRef.current.finished) {
      void finalizeActiveRankedRunOnServer();
    }

    if (targetMode === 'themed') {
      const pool =
        customList && customList.length > 0
          ? customList
          : motifFilter !== 'all'
            ? TACTICAL_PUZZLES.filter((p) => p.motif === motifFilter)
            : buildProgressiveRunQueue(TACTICAL_PUZZLES);
      const safePool = pool.length > 0 ? pool : TACTICAL_PUZZLES;
      const isMissedReview = Boolean(customList && customList.length > 0);
      activeRunRef.current = null;
      setDealtPuzzle(null);
      setMode('themed');
      setReviewingMissedOnly(isMissedReview);
      setQueue(safePool);
      setCursor(0);
      setScore(0);
      scoreRef.current = 0;
      setStreak(0);
      setBestStreakInRun(0);
      setLivesLeft(3);
      setSkipAvailable(true);
      setSecondsLeft(180);
      if (!customList) {
        setMissedPuzzles([]);
      }
      setRunStatus('active');
      loadThemedPuzzleIntoBoard(safePool[0], announceFirst);
      return;
    }

    setMode(targetMode);
    setReviewingMissedOnly(false);
    setIsStartingRun(true);
    try {
      const res = await apiStartPuzzleRun(targetMode);
      if (!res.runId || !res.puzzle) {
        throw new Error('Máy chủ chưa cấp phát đề bài cho lượt đấu này — vui lòng thử lại.');
      }
      activeRunRef.current = {
        runId: res.runId,
        runToken: res.runToken,
        mode: targetMode,
        finished: false,
      };
      const initialScore = res.score ?? 0;
      setScore(initialScore);
      scoreRef.current = initialScore;
      setStreak(0);
      setBestStreakInRun(0);
      setLivesLeft(res.livesLeft ?? 3);
      setSkipAvailable(Boolean(res.skipAvailable));
      setSecondsLeft(180);
      setMissedPuzzles([]);
      setRunStatus('active');
      playMoveSound('gameStart');
      loadServerPuzzleIntoBoard(res.puzzle, announceFirst);
    } catch (err) {
      activeRunRef.current = null;
      setRunStatus('idle');
      setRunStartError(
        err instanceof Error
          ? err.message
          : 'Không thể kết nối máy chủ để bắt đầu lượt xếp hạng. Vui lòng thử lại.',
      );
    } finally {
      setIsStartingRun(false);
    }
  };

  const advanceToNextThemedPuzzle = useCallback(
    (currentQueue: TacticalPuzzleItem[], currentIdx: number) => {
      if (currentQueue.length === 0) return;
      const nextIdx = currentIdx + 1 >= currentQueue.length ? 0 : currentIdx + 1;
      setCursor(nextIdx);
      loadThemedPuzzleIntoBoard(currentQueue[nextIdx], false);
    },
    [loadThemedPuzzleIntoBoard],
  );

  const handleBoardAttemptMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (
      runStatus !== 'active' ||
      puzzleDoneState !== 'playing' ||
      isSubmittingMoveRef.current
    ) {
      return;
    }

    const uci = `${from}${to}${promotion ?? ''}`;
    const prevFen = boardFen;
    const prevLastMove = lastMoveUci;
    const c = new Chess(prevFen);
    const moved = applyUciMove(c, uci);
    if (!moved) return;

    if (mode === 'themed') {
      const targetPuzzle = activeThemedPuzzle;
      if (!targetPuzzle) return;
      const currentStep = phaseStep;
      const currentQueue = queue;
      const currentCursor = cursor;

      isSubmittingMoveRef.current = true;
      setBoardFen(c.fen());
      setLastMoveUci(uci);

      void (async () => {
        try {
          const res = await apiCheckPracticePuzzleMove({
            puzzleId: targetPuzzle.id,
            stepIdx: currentStep,
            moveUci: uci,
          });

          if (!res.correct) {
            setBoardFen(prevFen);
            setLastMoveUci(prevLastMove);
            isSubmittingMoveRef.current = false;
            playMoveSound('wrong');
            setStreak(0);
            setCoachMsg(`Chưa phải nước tối ưu — gợi ý: ${targetPuzzle.hintVi}`);
            if (!reviewingMissedOnly) {
              setMissedPuzzles((prev) =>
                prev.some((x) => x.id === targetPuzzle.id) ? prev : [...prev, targetPuzzle],
              );
            }
            return;
          }

          setHintLevel(0);
          setRevealedSolutionUci(null);

          if (!res.completedPuzzle && res.opponentReplyUci) {
            playMoveSound(moved.captured ? 'capture' : 'move');
            setCoachMsg('Nước 1 chính xác! Đối phương vừa đỡ — hãy đi tiếp nước kết liễu!');
            clearStepTimer();
            const replyUci = res.opponentReplyUci;
            stepTimerRef.current = window.setTimeout(() => {
              const afterReply = new Chess(c.fen());
              const oppMoved = applyUciMove(afterReply, replyUci);
              if (oppMoved) {
                playMoveSound(oppMoved.captured ? 'capture' : 'move');
                setBoardFen(afterReply.fen());
                setLastMoveUci(replyUci);
                setPhaseStep(2);
              }
              isSubmittingMoveRef.current = false;
            }, 280);
            return;
          }

          const nextScore = scoreRef.current + 1;
          const nextStreak = streak + 1;
          setScore(nextScore);
          scoreRef.current = nextScore;
          setStreak(nextStreak);
          setBestStreakInRun((prev) => Math.max(prev, nextStreak));
          setPuzzleDoneState('solved');
          isSubmittingMoveRef.current = false;
          playStreakChime(nextStreak);
          setCelebration({
            targetSquare: to,
            xpGain: 5,
            badgeKind: nextStreak >= 5 ? 'brilliant' : undefined,
            labelVi: nextStreak >= 3 ? `Combo x${nextStreak}!` : 'Chính xác!',
          });
          const explain = res.explanationVi || 'Chính xác! Đòn chiến thuật rất sắc bén.';
          setCoachMsg(explain);
          speakCoach(explain);
          recordPracticeSession({
            mode: 'themed',
            score: 2,
            puzzlesSolved: 1,
          });
          clearStepTimer();
          stepTimerRef.current = window.setTimeout(() => {
            advanceToNextThemedPuzzle(currentQueue, currentCursor);
          }, 420);
        } catch (err) {
          setBoardFen(prevFen);
          setLastMoveUci(prevLastMove);
          isSubmittingMoveRef.current = false;
          setCoachMsg(
            err instanceof Error
              ? err.message
              : 'Mất kết nối tạm thời khi chấm nước đi — vui lòng thử lại.',
          );
        }
      })();
      return;
    }

    // Ranked Server-Authoritative Modes ('blitz_3m' & 'survival_3')
    const curRun = activeRunRef.current;
    const currentDealt = dealtPuzzle;
    if (!curRun || curRun.finished || !curRun.runId || !currentDealt) return;

    isSubmittingMoveRef.current = true;
    setBoardFen(c.fen());
    setLastMoveUci(uci);

    void (async () => {
      try {
        const res = await apiPlayPuzzleMove({
          runId: curRun.runId,
          moveUci: uci,
        });
        if (activeRunRef.current?.runId !== curRun.runId) {
          isSubmittingMoveRef.current = false;
          return;
        }

        setLivesLeft(res.livesLeft);
        setSkipAvailable(Boolean(res.skipAvailable));

        if (res.status === 'step_ok') {
          playMoveSound(moved.captured ? 'capture' : 'move');
          setCoachMsg('Nước 1 chính xác! Đối phương vừa đỡ — hãy đi tiếp nước kết liễu!');
          clearStepTimer();
          const replyUci = res.opponentReplyUci;
          stepTimerRef.current = window.setTimeout(() => {
            if (replyUci) {
              const afterReply = new Chess(c.fen());
              const oppMoved = applyUciMove(afterReply, replyUci);
              if (oppMoved) {
                playMoveSound(oppMoved.captured ? 'capture' : 'move');
                setBoardFen(afterReply.fen());
                setLastMoveUci(replyUci);
              }
            }
            setPhaseStep(2);
            isSubmittingMoveRef.current = false;
          }, 280);
          return;
        }

        if (res.status === 'puzzle_solved') {
          const nextScore = res.score;
          const nextStreak = streak + 1;
          setScore(nextScore);
          scoreRef.current = nextScore;
          setStreak(nextStreak);
          setBestStreakInRun((prev) => Math.max(prev, nextStreak));
          setPuzzleDoneState('solved');
          playStreakChime(nextStreak);
          setCelebration({
            targetSquare: to,
            badgeKind: nextStreak >= 5 ? 'brilliant' : undefined,
            labelVi: nextStreak >= 3 ? `Combo x${nextStreak}!` : 'Chính xác!',
          });
          if (res.explanationVi) {
            setCoachMsg(res.explanationVi);
          }

          if (res.runFinished || !res.nextPuzzle) {
            curRun.finished = true;
            clearStepTimer();
            stepTimerRef.current = window.setTimeout(() => {
              finishCompetitiveRun(
                nextScore,
                curRun.mode,
                `Xuất sắc! Bạn đã hoàn thành lượt đấu với ${nextScore} câu giải đúng!`,
                false,
              );
            }, 380);
            return;
          }

          clearStepTimer();
          const upcoming = res.nextPuzzle;
          stepTimerRef.current = window.setTimeout(() => {
            loadServerPuzzleIntoBoard(upcoming, false);
          }, 380);
          return;
        }

        if (res.status === 'wrong_move') {
          setBoardFen(prevFen);
          setLastMoveUci(prevLastMove);
          playMoveSound('wrong');
          setStreak(0);
          setScore(res.score);
          scoreRef.current = res.score;
          setLivesLeft(res.livesLeft);
          setPuzzleDoneState('failed');
          if (res.correctSolutionUci?.[0]) {
            setRevealedSolutionUci(res.correctSolutionUci[0]);
            setHintLevel(2);
          }
          setCoachMsg(
            res.explanationVi
              ? `Đáp án đúng: ${res.explanationVi}`
              : 'Nước đi chưa chính xác!',
          );

          const matchedPracticeItem = TACTICAL_PUZZLES.find(
            (tp) => tp.fen === currentDealt.fen,
          );
          if (matchedPracticeItem) {
            setMissedPuzzles((prev) =>
              prev.some((x) => x.id === matchedPracticeItem.id)
                ? prev
                : [...prev, matchedPracticeItem],
            );
          }

          if (
            res.runFinished ||
            (curRun.mode === 'survival_3' && res.livesLeft <= 0) ||
            !res.nextPuzzle
          ) {
            curRun.finished = true;
            clearStepTimer();
            stepTimerRef.current = window.setTimeout(() => {
              finishCompetitiveRun(
                res.score,
                curRun.mode,
                curRun.mode === 'survival_3'
                  ? `Kết thúc lượt Sinh Tồn với ${res.score} câu giải đúng.`
                  : `Kết thúc lượt Đua 3 Phút với ${res.score} câu giải đúng.`,
                false,
              );
            }, 550);
            return;
          }

          clearStepTimer();
          const upcoming = res.nextPuzzle;
          stepTimerRef.current = window.setTimeout(() => {
            loadServerPuzzleIntoBoard(upcoming, false);
          }, 550);
          return;
        }

        if (res.status === 'expired' || res.status === 'finished') {
          curRun.finished = true;
          finishCompetitiveRun(
            res.score,
            curRun.mode,
            `Phiên đấu đã kết thúc với ${res.score} câu giải đúng.`,
            false,
          );
          return;
        }

        if (res.status === 'skipped' && res.nextPuzzle) {
          loadServerPuzzleIntoBoard(res.nextPuzzle, false);
          return;
        }

        isSubmittingMoveRef.current = false;
      } catch (err) {
        setBoardFen(prevFen);
        setLastMoveUci(prevLastMove);
        isSubmittingMoveRef.current = false;
        setCoachMsg(
          err instanceof Error
            ? err.message
            : 'Mất kết nối tạm thời tới máy chủ — vui lòng đi lại nước vừa rồi.',
        );
      }
    })();
  };

  const handleSurvivalSkip = async () => {
    const curRun = activeRunRef.current;
    if (
      mode !== 'survival_3' ||
      runStatus !== 'active' ||
      !skipAvailable ||
      isSubmittingMoveRef.current ||
      !curRun ||
      curRun.finished ||
      !curRun.runId
    ) {
      return;
    }
    isSubmittingMoveRef.current = true;
    try {
      const res = await apiPlayPuzzleMove({
        runId: curRun.runId,
        action: 'skip',
      });
      if (activeRunRef.current?.runId !== curRun.runId) {
        isSubmittingMoveRef.current = false;
        return;
      }
      setSkipAvailable(false);
      setLivesLeft(res.livesLeft);
      playMoveSound('move');
      if (res.runFinished || res.status === 'expired' || res.status === 'finished') {
        curRun.finished = true;
        finishCompetitiveRun(
          res.score,
          'survival_3',
          `Kết thúc lượt Sinh Tồn với ${res.score} câu giải đúng.`,
          false,
        );
        return;
      }
      if (res.nextPuzzle) {
        loadServerPuzzleIntoBoard(res.nextPuzzle, false);
        return;
      }
      isSubmittingMoveRef.current = false;
    } catch (err) {
      isSubmittingMoveRef.current = false;
      setCoachMsg(
        err instanceof Error
          ? err.message
          : 'Không thể bỏ qua câu này lúc này — vui lòng thử lại.',
      );
    }
  };

  const handleThemedHintOrReveal = async () => {
    if (mode !== 'themed' || !activeThemedPuzzle || puzzleDoneState !== 'playing') return;
    if (hintLevel === 0) {
      setHintLevel(1);
      setCoachMsg(activeThemedPuzzle.hintPieceVi);
      speakCoach(activeThemedPuzzle.hintPieceVi);
      return;
    }
    if (isSubmittingMoveRef.current) return;
    isSubmittingMoveRef.current = true;
    const targetId = activeThemedPuzzle.id;
    const currentStep = phaseStep;
    const fallbackHint = activeThemedPuzzle.hintVi;
    try {
      const res = await apiCheckPracticePuzzleMove({
        puzzleId: targetId,
        stepIdx: currentStep,
        revealSolution: true,
      });
      const sol0 = res.solutionUci?.[0] ?? null;
      setRevealedSolutionUci(sol0);
      setHintLevel(2);
      const uciDisplay = sol0
        ? `Lời giải: ${sol0.slice(0, 2)} → ${sol0.slice(2, 4)}${
            sol0.length > 4 ? `=${sol0.slice(4).toUpperCase()}` : ''
          }.`
        : '';
      const msg = [uciDisplay, res.explanationVi || fallbackHint].filter(Boolean).join(' ');
      setCoachMsg(msg);
      speakCoach(msg);
    } catch {
      setHintLevel(2);
      setCoachMsg(fallbackHint);
      speakCoach(fallbackHint);
    } finally {
      isSubmittingMoveRef.current = false;
    }
  };

  const boardArrows = useMemo<BoardArrowAnnotation[]>(() => {
    if (!revealedSolutionUci) return [];
    if (mode !== 'themed' && puzzleDoneState !== 'failed') return [];
    if (mode === 'themed' && hintLevel < 2) return [];
    const parsed = parseUciMove(revealedSolutionUci);
    if (!parsed) return [];
    return [
      {
        from: parsed.from,
        to: parsed.to,
        color: puzzleDoneState === 'failed' ? 'red' : 'green',
        isKnightL: isKnightJumpGeometry(parsed.from, parsed.to),
      },
    ];
  }, [hintLevel, mode, puzzleDoneState, revealedSolutionUci]);

  const hintPieceSquare = useMemo(() => {
    if (mode !== 'themed' || hintLevel < 1 || puzzleDoneState !== 'playing') return null;
    if (revealedSolutionUci) {
      return revealedSolutionUci.slice(0, 2);
    }
    if (phaseStep === 1 && activeThemedPuzzle) {
      return extractHintSquareFromText(activeThemedPuzzle.hintPieceVi);
    }
    return null;
  }, [activeThemedPuzzle, hintLevel, mode, phaseStep, puzzleDoneState, revealedSolutionUci]);

  const orientation: 'white' | 'black' =
    activePrompt?.sideToMove === 'b' ? 'black' : 'white';
  const sideLabelVi = activePrompt?.sideToMove === 'b' ? 'Quân Đen đi' : 'Quân Trắng đi';

  const handleSelectMode = (nextMode: PuzzleRunMode) => {
    if (nextMode === mode && runStatus !== 'finished') return;
    if (activeRunRef.current && !activeRunRef.current.finished) {
      void finalizeActiveRankedRunOnServer();
    }
    clearStepTimer();
    stopSpeech();
    isSubmittingMoveRef.current = false;
    setRunStartError(null);
    setMode(nextMode);
    if (nextMode === 'themed') {
      void startRun('themed', selectedMotif, undefined, false);
    } else {
      setRunStatus('idle');
      setPuzzleDoneState('playing');
      setHintLevel(0);
      setRevealedSolutionUci(null);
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
              <SideColorChip side={activePrompt?.sideToMove === 'b' ? 'b' : 'w'} />
              <span>{sideLabelVi}</span>
            </span>
            {activePrompt && runStatus === 'active' && (
              <span className="font-mono text-xs font-bold text-[#9E9B95]">
                ~{activePrompt.difficultyElo} Elo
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
                {runStartError && (
                  <p className="rounded-lg border border-[#EF4444]/40 bg-[#2B1D1D] px-2.5 py-1.5 text-[11px] leading-snug text-[#FCA5A5]">
                    {runStartError}
                  </p>
                )}
                <button
                  type="button"
                  disabled={isStartingRun}
                  onClick={() => void startRun(mode)}
                  className="btn-chess-primary w-full py-2.5 text-xs disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{isStartingRun ? 'Đang khởi tạo...' : 'Bắt đầu ngay'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="mt-1.5 flex w-full items-center justify-between px-1 text-xs font-semibold text-[#9E9B95]">
          <span>
            {activePrompt
              ? `${SHORT_MOTIF_LABELS[activePrompt.motif] ?? activePrompt.motifLabelVi}`
              : 'Chiến thuật'}
          </span>
          {activePrompt && (
            <button
              type="button"
              onClick={() =>
                onPlayPositionVsBot({
                  fen: activePrompt.fen,
                  labelVi: `Thế cờ · ${activePrompt.titleVi}`,
                  playerColor: activePrompt.sideToMove,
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
                      activeRunRef.current &&
                      !activeRunRef.current.finished
                    ) {
                      clearStepTimer();
                      setRunStatus('finished');
                      await finalizeActiveRankedRunOnServer();
                    }
                    onOpenLeaderboard();
                  }}
                  title="Xem Bảng Xếp Hạng Tháng"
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
            /* Clean Single Pre-Start Screen for Blitz / Survival */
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

              {runStartError && (
                <div className="rounded-lg border border-[#EF4444]/40 bg-[#2B1D1D] px-3 py-2 text-xs leading-relaxed text-[#FCA5A5]">
                  {runStartError}
                </div>
              )}

              <button
                type="button"
                data-testid="start-puzzle-rush-btn"
                disabled={isStartingRun}
                onClick={() => void startRun(mode)}
                className="btn-chess-primary w-full py-3 text-sm disabled:opacity-60"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>
                  {isStartingRun
                    ? 'Đang kết nối máy chủ...'
                    : runStartError
                      ? 'Thử lại ngay'
                      : mode === 'blitz_3m'
                        ? 'Bắt đầu Đua 3 Phút'
                        : 'Bắt đầu Sinh Tồn'}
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
                  disabled={isStartingRun}
                  onClick={() => void startRun(mode)}
                  className="btn-chess-primary w-full py-2.5 text-xs disabled:opacity-60"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{isStartingRun ? 'Đang khởi tạo...' : 'Chơi lượt mới'}</span>
                </button>

                {missedPuzzles.length > 0 && (
                  <button
                    type="button"
                    data-testid="retry-missed-puzzles-btn"
                    onClick={() => void startRun('themed', 'all', missedPuzzles)}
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
                {/* Clear Turn & Status Banner */}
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
                        <SideColorChip side={activePrompt?.sideToMove === 'b' ? 'b' : 'w'} />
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

                    {activePrompt && (
                      <span
                        className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-extrabold"
                        style={{
                          backgroundColor: `${TACTICAL_MOTIF_META[activePrompt.motif].accentHex}22`,
                          color: TACTICAL_MOTIF_META[activePrompt.motif].accentHex,
                        }}
                      >
                        {SHORT_MOTIF_LABELS[activePrompt.motif] ?? activePrompt.motifLabelVi}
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
                            void startRun('themed', 'all');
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
                                  void startRun('themed', mKey);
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

              {/* Bottom Action Controls (Hints disabled in ranked modes; only themed mode has hints / Xem lời giải) */}
              {mode === 'themed' && activeThemedPuzzle ? (
                <div className="pt-1">
                  {puzzleDoneState === 'playing' ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid="themed-puzzle-hint-btn"
                        onClick={() => void handleThemedHintOrReveal()}
                        className="btn-chess-secondary py-2.5 text-xs text-[#FFE29A]"
                      >
                        <Lightbulb className="h-3.5 w-3.5 text-[#F5C563]" />
                        <span>{hintLevel === 0 ? 'Gợi ý quân đi' : 'Xem lời giải'}</span>
                      </button>

                      <button
                        type="button"
                        data-testid="themed-skip-puzzle-btn"
                        onClick={() => advanceToNextThemedPuzzle(queue, cursor)}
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
                      onClick={() => advanceToNextThemedPuzzle(queue, cursor)}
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
                      onClick={() => void handleSurvivalSkip()}
                      className="btn-chess-secondary w-full py-2 text-xs text-[#FFE29A]"
                    >
                      <SkipForward className="h-3.5 w-3.5 text-[#F5C563]" />
                      <span>Bỏ qua câu này (còn 1 lượt)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      finishCompetitiveRun(
                        scoreRef.current,
                        mode === 'survival_3' ? 'survival_3' : 'blitz_3m',
                        `Đã kết thúc lượt đấu với ${scoreRef.current} câu giải đúng.`,
                        true,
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
