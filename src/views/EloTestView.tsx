import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  HelpCircle,
  ShieldAlert,
  SkipForward,
  XCircle,
} from 'lucide-react';
import { ChessPieceSvg } from '@/components/ChessPieces';
import { CoachDialogCard } from '@/components/CoachDialogCard';
import { EvalBar } from '@/components/EvalBar';
import { GameIcon } from '@/components/GameIcon';
import { InteractiveBoard, type SolvedCelebration } from '@/components/InteractiveBoard';
import { applyUciMove, getStepHintPieceSpeechVi } from '@/core/chess/boardUtils';
import {
  computeContinuousAttemptScore,
  computeEloPlacementResult,
  createInitialEloCatState,
  ELO_TEST_TOTAL_QUESTIONS,
  type EloCatState,
  pickNextCatQuestion,
  resolveQuestionPillar,
  updateEloCatState,
} from '@/core/elo/adaptiveElo';
import { evaluatePositionBalancedCp } from '@/core/engine/localEngine';
import { ELO_QUESTIONS } from '@/data/eloQuestions';
import { ELO_ANCHOR_OPTIONS, ELO_PILLAR_META } from '@/shared/constants';
import type {
  EloAnchorId,
  EloAnswerRecord,
  EloPillar,
  EloPillarScores,
  EloPlacementResult,
  EloQuestion,
} from '@/shared/types';
import { useApp } from '@/state/AppContext';
import { playMoveSound } from '@/utils/chessSounds';
import { prefetchVietnameseTts, speakVietnamese, stopSpeech } from '@/utils/speech';

interface EloTestViewProps {
  onFinished: () => void;
  onDefer?: () => void;
  onChooseZeroTrack?: () => void;
  isVisible?: boolean;
}

type TestPhase = 'anchor' | 'testing' | 'result';

const RADAR_PILLARS: readonly EloPillar[] = [
  'rulesSafety',
  'tactics',
  'opening',
  'strategy',
  'endgame',
];

const ANCHOR_PIECE_MAP: Record<EloAnchorId, PieceSymbol> = {
  newcomer: 'p',
  casual: 'n',
  intermediate: 'r',
  club: 'q',
};

const SECOND_CHANCE_NUDGE_VI =
  'Chưa phải nước tối ưu! Bạn còn 1 lượt suy nghĩ lại (hoặc bấm Gợi ý).';

const PillarPentagonRadar: React.FC<{ scores: EloPillarScores }> = ({ scores }) => {
  const cx = 160;
  const cy = 144;
  const maxR = 78;
  const rings = [0.25, 0.5, 0.75, 1];

  const getPoint = (idx: number, radiusFraction: number) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / 5;
    return {
      x: cx + maxR * radiusFraction * Math.cos(angle),
      y: cy + maxR * radiusFraction * Math.sin(angle),
    };
  };

  const dataPoints = RADAR_PILLARS.map((p, idx) => {
    const val = Math.max(12, Math.min(100, scores[p] ?? 50));
    return {
      pillar: p,
      score: scores[p] ?? 50,
      ...getPoint(idx, val / 100),
    };
  });

  const dataPolygon = dataPoints.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');

  return (
    <svg
      viewBox="0 0 320 284"
      className="mx-auto h-auto w-full max-w-[300px] select-none"
      role="img"
      aria-label="Biểu đồ ngũ giác 5 trụ cột năng lực Cờ Vua"
    >
      {/* Concentric Pentagon Reference Rings */}
      {rings.map((ring) => {
        const pts = RADAR_PILLARS.map((_, idx) => {
          const p = getPoint(idx, ring);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        }).join(' ');
        return (
          <polygon
            key={ring}
            points={pts}
            fill={ring === 1 ? 'rgba(14, 18, 27, 0.72)' : 'none'}
            stroke="rgba(148, 163, 184, 0.22)"
            strokeWidth={ring === 1 ? 1.4 : 1}
            strokeDasharray={ring < 1 ? '3 3' : undefined}
          />
        );
      })}

      {/* 5 Radial Axis Spokes */}
      {RADAR_PILLARS.map((pillar, idx) => {
        const outer = getPoint(idx, 1);
        return (
          <line
            key={pillar}
            x1={cx}
            y1={cy}
            x2={outer.x}
            y2={outer.y}
            stroke="rgba(148, 163, 184, 0.2)"
            strokeWidth={1}
          />
        );
      })}

      {/* Player Skill Polygon */}
      <polygon
        points={dataPolygon}
        fill="rgba(129, 182, 76, 0.26)"
        stroke="#81B64C"
        strokeWidth={2.3}
        strokeLinejoin="round"
      />

      {/* Colored Vertex Nodes */}
      {dataPoints.map((pt) => (
        <circle
          key={pt.pillar}
          cx={pt.x}
          cy={pt.y}
          r={4.6}
          fill={ELO_PILLAR_META[pt.pillar].colorHex}
          stroke="#0E121B"
          strokeWidth={1.6}
        />
      ))}

      {/* Outer Pillar Labels + Scores */}
      {RADAR_PILLARS.map((pillar, idx) => {
        const labelPt = getPoint(idx, 1.24);
        const meta = ELO_PILLAR_META[pillar];
        const val = scores[pillar] ?? 50;
        const anchor: 'middle' | 'start' | 'end' =
          idx === 0 ? 'middle' : idx <= 2 ? 'start' : 'end';
        const dyOffset = idx === 0 ? -6 : idx === 2 || idx === 3 ? 6 : 0;

        return (
          <g key={pillar} transform={`translate(${labelPt.x.toFixed(1)}, ${(labelPt.y + dyOffset).toFixed(1)})`}>
            <text
              textAnchor={anchor}
              y={-2}
              fill="#E2E8F0"
              fontSize="11"
              fontWeight="700"
            >
              {meta.shortVi}
            </text>
            <text
              textAnchor={anchor}
              y={12}
              fill={meta.colorHex}
              fontSize="11"
              fontWeight="800"
              fontFamily="monospace"
            >
              {val}/100
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const EloTestView: React.FC<EloTestViewProps> = ({
  onFinished,
  onDefer,
  onChooseZeroTrack,
  isVisible = true,
}) => {
  const {
    user,
    chooseZeroBeginnerTrack,
    applyEloTestResult,
    voiceGender,
    voiceRate,
    voiceVolume,
    voiceMuted,
  } = useApp();

  const [phase, setPhase] = useState<TestPhase>('anchor');
  const recentSeenIds = useMemo<Set<string>>(
    () => new Set(user?.recentEloQuestionIds ?? []),
    [user?.recentEloQuestionIds],
  );

  const [catState, setCatState] = useState<EloCatState>(() => createInitialEloCatState('casual'));
  const [answeredIds, setAnsweredIds] = useState<Set<string>>(() => new Set());
  const [pillarCounts, setPillarCounts] = useState<Partial<Record<EloPillar, number>>>({});
  const [records, setRecords] = useState<EloAnswerRecord[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<EloQuestion | null>(null);

  // Per-question & multi-step board state
  const [subStep, setSubStep] = useState<1 | 2>(1);
  const [activePuzzleFen, setActivePuzzleFen] = useState<string>('');
  const [transientBoardFen, setTransientBoardFen] = useState<string | null>(null);
  const [lastMoveUci, setLastMoveUci] = useState<string | null>(null);
  const [isTransitioningSubStep, setIsTransitioningSubStep] = useState<boolean>(false);

  // 2-try protection & 2-step progressive hints
  const [triesOnCurrentStep, setTriesOnCurrentStep] = useState<number>(0);
  const [totalMistakesInQuestion, setTotalMistakesInQuestion] = useState<number>(0);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [maxHintUsed, setMaxHintUsed] = useState<0 | 1 | 2>(0);
  const [secondChanceMessageVi, setSecondChanceMessageVi] = useState<string | null>(null);
  const [transitionMessageVi, setTransitionMessageVi] = useState<string | null>(null);
  const [questionStartedAtMs, setQuestionStartedAtMs] = useState<number>(() => Date.now());

  const [stepFeedback, setStepFeedback] = useState<{
    isCorrect: boolean;
    usedFullHintArrow: boolean;
    messageVi: string;
    playedUci?: string;
    boardFenAfter?: string;
    solutionArrowUci?: string;
  } | null>(null);
  const [solvedCelebration, setSolvedCelebration] = useState<SolvedCelebration | null>(null);
  const [hoveredSquare, setHoveredSquare] = useState<string | null>(null);
  const [finalResult, setFinalResult] = useState<EloPlacementResult | null>(null);

  const wrongSnapTimerRef = useRef<number | null>(null);
  const replyTimerRef = useRef<number | null>(null);

  const clearPendingTimers = useCallback(() => {
    if (wrongSnapTimerRef.current !== null) {
      window.clearTimeout(wrongSnapTimerRef.current);
      wrongSnapTimerRef.current = null;
    }
    if (replyTimerRef.current !== null) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearPendingTimers();
      stopSpeech();
    };
  }, [clearPendingTimers]);

  const voiceStateRef = useRef({
    voiceGender,
    voiceRate,
    voiceVolume,
    voiceMuted,
    isVisible,
  });
  voiceStateRef.current = {
    voiceGender,
    voiceRate,
    voiceVolume,
    voiceMuted,
    isVisible,
  };

  const speakCoachLine = useCallback((text?: string | null) => {
    const v = voiceStateRef.current;
    if (!text || !v.isVisible || v.voiceMuted || v.voiceVolume <= 0.001) return;
    speakVietnamese(text, {
      gender: v.voiceGender,
      rate: v.voiceRate,
      volume: v.voiceVolume,
      muted: v.voiceMuted,
      queueIfSpeaking: false,
    });
  }, []);

  const loadQuestionIntoBoard = useCallback(
    (q: EloQuestion, shouldSpeakPrompt = true) => {
      clearPendingTimers();
      setCurrentQuestion(q);
      setSubStep(1);
      setActivePuzzleFen(q.fen);
      setTransientBoardFen(null);
      setLastMoveUci(null);
      setIsTransitioningSubStep(false);
      setTriesOnCurrentStep(0);
      setTotalMistakesInQuestion(0);
      setHintLevel(0);
      setMaxHintUsed(0);
      setSecondChanceMessageVi(null);
      setTransitionMessageVi(null);
      setStepFeedback(null);
      setSolvedCelebration(null);
      setHoveredSquare(null);
      setQuestionStartedAtMs(Date.now());

      const v = voiceStateRef.current;
      prefetchVietnameseTts(
        [
          q.promptVi,
          q.secondPromptVi,
          q.hintPieceVi,
          q.hintVi,
          q.secondHintVi,
          SECOND_CHANCE_NUDGE_VI,
          `Chính xác! ${q.explanationVi}`,
        ],
        { gender: v.voiceGender, rate: v.voiceRate, muted: v.voiceMuted },
      );

      if (shouldSpeakPrompt) {
        speakCoachLine(q.promptVi);
      }
    },
    [clearPendingTimers, speakCoachLine],
  );

  const handleStartWithAnchor = (anchorId: EloAnchorId) => {
    stopSpeech();
    clearPendingTimers();
    const initialCat = createInitialEloCatState(anchorId);
    const freshAnswered = new Set<string>();
    const freshPillars: Partial<Record<EloPillar, number>> = {};

    const firstQ = pickNextCatQuestion({
      bank: ELO_QUESTIONS,
      answeredIds: freshAnswered,
      mu: initialCat.mu,
      pillarCounts: freshPillars,
      recentSeenIds,
    });

    setCatState(initialCat);
    setAnsweredIds(freshAnswered);
    setPillarCounts(freshPillars);
    setRecords([]);
    setFinalResult(null);

    if (!firstQ) {
      const fallbackRes = computeEloPlacementResult([], initialCat.mu, initialCat.rd);
      setFinalResult(fallbackRes);
      setPhase('result');
      speakCoachLine(fallbackRes.summaryVi);
      return;
    }

    loadQuestionIntoBoard(firstQ, true);
    setPhase('testing');
  };

  const handleChooseZeroTrack = () => {
    stopSpeech();
    clearPendingTimers();
    if (onChooseZeroTrack) {
      onChooseZeroTrack();
      return;
    }
    chooseZeroBeginnerTrack();
    onFinished();
  };

  const handleDeferNow = () => {
    stopSpeech();
    if (onDefer) {
      onDefer();
      return;
    }
    onFinished();
  };

  // Pre-warm audio for this Elo question's feedback & second-chance nudge while the user is thinking
  useEffect(() => {
    if (phase !== 'testing' || !currentQuestion) return;
    prefetchVietnameseTts(
      [
        SECOND_CHANCE_NUDGE_VI,
        `Chính xác! ${currentQuestion.explanationVi}`,
        `Đã nắm được ý tưởng! ${currentQuestion.explanationVi}`,
        `Không sao cả! ${currentQuestion.explanationVi}`,
        `Chưa tối ưu! ${currentQuestion.explanationVi}`,
      ],
      { gender: voiceGender, rate: voiceRate, muted: voiceMuted },
    );
  }, [phase, currentQuestion?.id, voiceGender, voiceRate, voiceMuted]);

  const orientation = useMemo<'white' | 'black'>(() => {
    if (!currentQuestion) return 'white';
    return currentQuestion.fen.split(' ')[1] === 'b' ? 'black' : 'white';
  }, [currentQuestion]);

  const isMultiStepQuestion = Boolean(
    currentQuestion?.opponentReplyUci && currentQuestion?.secondSolutionUci?.length,
  );

  const activeExpectedSolutions = useMemo<string[]>(() => {
    if (!currentQuestion) return [];
    if (subStep === 2 && currentQuestion.secondSolutionUci?.length) {
      return currentQuestion.secondSolutionUci;
    }
    return currentQuestion.solutionUci;
  }, [currentQuestion, subStep]);

  const activeHint1 = useMemo(() => {
    if (!currentQuestion || !activePuzzleFen) {
      return { square: null, speechVi: '' };
    }
    const customPieceHint =
      subStep === 2 ? currentQuestion.secondHintPieceVi : currentQuestion.hintPieceVi;
    return getStepHintPieceSpeechVi(activePuzzleFen, activeExpectedSolutions[0], customPieceHint);
  }, [currentQuestion, activePuzzleFen, activeExpectedSolutions, subStep]);

  const activeFullHintVi = useMemo(() => {
    if (!currentQuestion) return '';
    if (subStep === 2) {
      return (
        currentQuestion.secondHintVi ??
        'Quan sát điểm yếu vừa mở ra sau nước đáp trả của đối phương để tung đòn quyết định!'
      );
    }
    return currentQuestion.hintVi;
  }, [currentQuestion, subStep]);

  const activeBasePromptVi = useMemo(() => {
    if (!currentQuestion) return '';
    if (subStep === 2) {
      return (
        currentQuestion.secondPromptVi ??
        'Đối phương vừa đáp trả. Bạn sẽ đi nước tiếp theo thế nào?'
      );
    }
    return currentQuestion.promptVi;
  }, [currentQuestion, subStep]);

  const displayedBoardFen =
    stepFeedback?.boardFenAfter ?? transientBoardFen ?? activePuzzleFen ?? currentQuestion?.fen ?? '';

  // Pause voice when user clicks "Tôi chưa muốn làm ngay bây giờ", and re-speak current question when returning
  const prevVisibleRef = useRef<boolean>(isVisible);
  useEffect(() => {
    const wasVisible = prevVisibleRef.current;
    prevVisibleRef.current = isVisible;
    if (!isVisible) {
      stopSpeech();
      return;
    }
    if (!wasVisible && phase === 'testing' && currentQuestion) {
      speakCoachLine(stepFeedback ? stepFeedback.messageVi : activeBasePromptVi);
    }
  }, [activeBasePromptVi, currentQuestion, isVisible, phase, speakCoachLine, stepFeedback]);

  const currentEvalCp = useMemo(() => {
    if (!displayedBoardFen) return 0;
    try {
      return evaluatePositionBalancedCp(displayedBoardFen);
    } catch {
      return 0;
    }
  }, [displayedBoardFen]);

  const concludeQuestion = (params: {
    solved: boolean;
    skipped: boolean;
    finalPlayedUci?: string;
  }) => {
    if (!currentQuestion) return;
    const { solved, skipped, finalPlayedUci } = params;

    clearPendingTimers();
    setIsTransitioningSubStep(false);
    setTransientBoardFen(null);
    setSecondChanceMessageVi(null);
    setTransitionMessageVi(null);

    playMoveSound(solved ? 'success' : 'wrong');

    let boardFenAfter = activePuzzleFen || currentQuestion.fen;
    if (solved && finalPlayedUci && finalPlayedUci.length >= 4) {
      try {
        const c = new Chess(activePuzzleFen || currentQuestion.fen);
        c.move({
          from: finalPlayedUci.slice(0, 2) as Square,
          to: finalPlayedUci.slice(2, 4) as Square,
          promotion: (finalPlayedUci[4] as PieceSymbol) || undefined,
        });
        boardFenAfter = c.fen();
        setSolvedCelebration({
          targetSquare: finalPlayedUci.slice(2, 4),
          labelVi: maxHintUsed === 2 ? 'Đã học nước đi!' : 'Chính xác!',
          xpGain: maxHintUsed === 2 ? 5 : totalMistakesInQuestion > 0 || maxHintUsed === 1 ? 12 : 20,
        });
      } catch {
        setSolvedCelebration(null);
      }
    } else {
      setSolvedCelebration(null);
    }

    const solveTimeMs = Math.max(400, Date.now() - questionStartedAtMs);
    const triesUsed = solved
      ? 1 + totalMistakesInQuestion
      : Math.max(1, totalMistakesInQuestion + (skipped ? 0 : 1));

    const { score, fastBonusElo } = computeContinuousAttemptScore({
      solved,
      skipped,
      triesUsed,
      hintLevelUsed: maxHintUsed,
      solveTimeMs,
    });

    const { nextState, expectedScore } = updateEloCatState(catState, currentQuestion, {
      score,
      hintLevelUsed: maxHintUsed,
      fastBonusElo,
    });

    const pillar = resolveQuestionPillar(currentQuestion);
    const nextRecord: EloAnswerRecord = {
      questionId: currentQuestion.id,
      difficultyElo: currentQuestion.difficultyElo,
      category: currentQuestion.category,
      pillar,
      discrimination: currentQuestion.discrimination ?? 1.0,
      isCorrect: solved,
      skipped,
      score,
      expectedScore,
      triesUsed,
      hintLevelUsed: maxHintUsed,
      solveTimeMs,
      muAfter: nextState.mu,
      rdAfter: Math.round(nextState.rd),
    };

    const nextRecords = [...records, nextRecord];
    const nextAnswered = new Set(answeredIds);
    nextAnswered.add(currentQuestion.id);
    const nextPillarCounts: Partial<Record<EloPillar, number>> = {
      ...pillarCounts,
      [pillar]: (pillarCounts[pillar] ?? 0) + 1,
    };

    const feedbackText = solved
      ? maxHintUsed === 2
        ? `Đã nắm được ý tưởng! ${currentQuestion.explanationVi}`
        : `Chính xác! ${currentQuestion.explanationVi}`
      : skipped
        ? `Không sao cả! ${currentQuestion.explanationVi}`
        : `Chưa tối ưu! ${currentQuestion.explanationVi}`;

    setCatState(nextState);
    setRecords(nextRecords);
    setAnsweredIds(nextAnswered);
    setPillarCounts(nextPillarCounts);
    setStepFeedback({
      isCorrect: solved,
      usedFullHintArrow: maxHintUsed === 2,
      messageVi: feedbackText,
      playedUci: finalPlayedUci,
      boardFenAfter,
      solutionArrowUci: !solved ? activeExpectedSolutions[0] : undefined,
    });

    if (!voiceMuted) {
      speakVietnamese(feedbackText, {
        gender: voiceGender,
        rate: voiceRate,
        volume: voiceVolume,
        muted: voiceMuted,
      });
    }
  };

  const handleAttemptMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (!currentQuestion || stepFeedback || isTransitioningSubStep) return;

    const uci = `${from}${to}${promotion ?? ''}`;
    const isStepCorrect =
      activeExpectedSolutions.includes(uci) ||
      (promotion === 'q' && activeExpectedSolutions.includes(`${from}${to}`)) ||
      (!promotion && activeExpectedSolutions.includes(`${from}${to}`));

    if (!isStepCorrect) {
      // 2-Try Second-Chance Protection on first wrong move (when full arrow hint hasn't been revealed)
      if (triesOnCurrentStep === 0 && hintLevel < 2) {
        playMoveSound('wrong');
        setTriesOnCurrentStep(1);
        setTotalMistakesInQuestion((prev) => prev + 1);
        setSecondChanceMessageVi(SECOND_CHANCE_NUDGE_VI);

        let wrongFen: string | null = null;
        try {
          const temp = new Chess(activePuzzleFen);
          const moved = temp.move({ from, to, promotion });
          if (moved) wrongFen = temp.fen();
        } catch {
          // Ignore
        }

        if (wrongFen) {
          setTransientBoardFen(wrongFen);
          setLastMoveUci(uci);
          setIsTransitioningSubStep(true);
          wrongSnapTimerRef.current = window.setTimeout(() => {
            wrongSnapTimerRef.current = null;
            setTransientBoardFen(null);
            setLastMoveUci(
              subStep === 2 ? (currentQuestion.opponentReplyUci ?? null) : null,
            );
            setIsTransitioningSubStep(false);
          }, 650);
        }

        if (!voiceMuted) {
          speakVietnamese(SECOND_CHANCE_NUDGE_VI, {
            gender: voiceGender,
            rate: voiceRate,
            volume: voiceVolume,
            muted: voiceMuted,
          });
        }
        return;
      }

      // 2nd wrong move -> conclude question as unsolved
      setTotalMistakesInQuestion((prev) => prev + 1);
      concludeQuestion({ solved: false, skipped: false, finalPlayedUci: uci });
      return;
    }

    // Correct move on Step 1 of a Multi-Step (2-Move) Calculation Question
    if (
      subStep === 1 &&
      currentQuestion.opponentReplyUci &&
      currentQuestion.secondSolutionUci?.length
    ) {
      let fenAfterMove1 = activePuzzleFen;
      try {
        const chess1 = new Chess(activePuzzleFen);
        const move1 = chess1.move({
          from,
          to,
          promotion: promotion || (activeExpectedSolutions[0]?.[4] as PieceSymbol | undefined),
        });
        fenAfterMove1 = chess1.fen();
        playMoveSound(
          chess1.inCheck() ? 'check' : move1?.captured ? 'capture' : 'move',
        );
      } catch {
        playMoveSound('move');
      }

      setActivePuzzleFen(fenAfterMove1);
      setTransientBoardFen(null);
      setLastMoveUci(uci);
      setSecondChanceMessageVi(null);
      setTransitionMessageVi('Bước 1/2 chính xác! Đối phương đang đáp trả...');
      setIsTransitioningSubStep(true);

      const replyUci = currentQuestion.opponentReplyUci;
      replyTimerRef.current = window.setTimeout(() => {
        replyTimerRef.current = null;
        try {
          const chessReply = new Chess(fenAfterMove1);
          const replyMove = applyUciMove(chessReply, replyUci);
          playMoveSound(
            chessReply.inCheck() ? 'check' : replyMove?.captured ? 'capture' : 'move',
          );
          setActivePuzzleFen(chessReply.fen());
          setLastMoveUci(replyUci);
        } catch {
          // Keep current FEN if fallback
        }
        setSubStep(2);
        setHintLevel(0);
        setTriesOnCurrentStep(0);
        setTransitionMessageVi(null);
        setIsTransitioningSubStep(false);
        const step2Text =
          currentQuestion.secondPromptVi ??
          'Đối phương vừa đáp trả. Bạn sẽ đi nước tiếp theo thế nào?';
        speakCoachLine(step2Text);
      }, 480);

      return;
    }

    // Single-step solved OR Step 2/2 solved!
    concludeQuestion({ solved: true, skipped: false, finalPlayedUci: uci });
  };

  const handleHintClick = () => {
    if (!currentQuestion || stepFeedback || isTransitioningSubStep) return;
    setSecondChanceMessageVi(null);

    if (hintLevel === 0) {
      setHintLevel(1);
      setMaxHintUsed((prev) => (prev < 1 ? 1 : prev));
      if (!voiceMuted && activeHint1.speechVi) {
        speakVietnamese(activeHint1.speechVi, {
          gender: voiceGender,
          rate: voiceRate,
          volume: voiceVolume,
          muted: voiceMuted,
        });
      }
      return;
    }

    setHintLevel(2);
    setMaxHintUsed(2);
    if (!voiceMuted && activeFullHintVi) {
      speakVietnamese(activeFullHintVi, {
        gender: voiceGender,
        rate: voiceRate,
        volume: voiceVolume,
        muted: voiceMuted,
      });
    }
  };

  const handleNext = () => {
    stopSpeech();
    if (records.length >= ELO_TEST_TOTAL_QUESTIONS) {
      const res = computeEloPlacementResult(records, catState.mu, catState.rd);
      setFinalResult(res);
      setPhase('result');
      speakCoachLine(res.summaryVi);
      return;
    }

    const nextQ = pickNextCatQuestion({
      bank: ELO_QUESTIONS,
      answeredIds,
      mu: catState.mu,
      pillarCounts,
      recentSeenIds,
    });

    if (!nextQ) {
      const res = computeEloPlacementResult(records, catState.mu, catState.rd);
      setFinalResult(res);
      setPhase('result');
      speakCoachLine(res.summaryVi);
      return;
    }

    loadQuestionIntoBoard(nextQ, true);
  };

  // =========================================================================
  // PHASE 1: SELF-ANCHOR SELECTION SCREEN (EMBEDDED BESIDE SIDEBAR)
  // =========================================================================
  if (phase === 'anchor') {
    return (
      <div className="flex w-full items-center justify-center px-2 py-4 sm:px-4 sm:py-6 text-slate-100">
        <div className="w-full max-w-4xl">
          {/* Prominent Top Bar: Back ("Tôi chưa muốn làm ngay bây giờ") + Skip to 400 Elo */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 p-3 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-sm">
            <button
              type="button"
              onClick={handleDeferNow}
              className="inline-flex items-center gap-2 rounded-xl border-2 border-[#F5C563] bg-[#E58F2A]/20 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#FDE68A] shadow-[0_3px_12px_rgba(245,197,99,0.18)] transition hover:bg-[#E58F2A]/30 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              Tôi chưa muốn làm ngay bây giờ
            </button>

            <button
              type="button"
              onClick={handleChooseZeroTrack}
              className="inline-flex items-center gap-2 rounded-xl border border-[#81B64C]/80 bg-[#81B64C]/18 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#c9f09f] transition hover:bg-[#81B64C]/30 hover:text-white"
            >
              <BookOpen className="h-4 w-4 shrink-0" />
              Học từ đầu (400 Elo · Học từ Ải 1)
            </button>
          </div>

          <div className="mb-7 text-center">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-400/[0.16] bg-[#1F2637] px-3.5 py-1 text-xs font-bold text-[#F5C563] shadow-sm">
              <GameIcon name="compass" className="h-3.5 w-3.5 text-[#81B64C]" />
              Định vị Elo Thích ứng · 10 thử thách đa chiều
            </div>
            <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Bước 1/2: Chọn mức quen thuộc hiện tại của bạn
            </h1>
            <p className="mx-auto mt-2.5 max-w-2xl text-sm leading-relaxed text-slate-300">
              Hệ thống thích ứng sẽ dựa vào mốc này để chọn câu mở đầu vừa sức, sau đó tự tăng/giảm
              độ khó theo từng nước đi thực tế của bạn.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {ELO_ANCHOR_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleStartWithAnchor(opt.id)}
                className="group flex flex-col justify-between rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 p-5 text-left shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-sm transition duration-150 hover:-translate-y-0.5 hover:bg-[#1F2637]"
                style={{
                  borderColor: undefined,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = opt.accentHex;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = '';
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-400/[0.16] bg-[#0E121B] shadow-inner">
                      <ChessPieceSvg
                        color="w"
                        type={ANCHOR_PIECE_MAP[opt.id]}
                        className="h-9 w-9"
                      />
                    </div>
                    <span
                      className="rounded-lg px-2.5 py-1 font-display text-xs font-extrabold tabular-nums"
                      style={{
                        backgroundColor: `${opt.accentHex}22`,
                        color: opt.accentHex,
                      }}
                    >
                      {opt.badgeVi}
                    </span>
                  </div>

                  <h2 className="mt-3.5 font-display text-lg font-extrabold tracking-wide text-white">
                    {opt.titleVi}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{opt.descVi}</p>
                </div>

                <div
                  className="mt-4 inline-flex items-center gap-1.5 font-display text-xs font-extrabold tabular-nums transition-transform group-hover:translate-x-1"
                  style={{ color: opt.accentHex }}
                >
                  Bắt đầu từ mốc ~{opt.mu0} Elo
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </button>
            ))}
          </div>

          <div className="mt-6 text-center text-xs text-slate-400">
            Bạn cũng có thể bấm <strong className="text-[#c9f09f]">&quot;Học từ đầu (400 Elo · Học từ Ải 1)&quot;</strong> ở góc trên nếu chưa biết cách đi các quân cờ.
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PHASE 3: RICH DIAGNOSTIC REPORT (ONE-TIME PLACEMENT, NO RETAKE)
  // =========================================================================
  if (phase === 'result' && finalResult) {
    const rd = finalResult.ratingDeviation ?? 65;
    const [ciLow, ciHigh] = finalResult.confidenceInterval ?? [
      Math.max(150, finalResult.estimatedElo - rd),
      Math.min(1850, finalResult.estimatedElo + rd),
    ];
    const confLabel = finalResult.confidenceLabelVi ?? 'Độ tin cậy cao';
    const pillarScores: EloPillarScores = finalResult.pillarScores ?? {
      rulesSafety: finalResult.skillScores.openingSafety,
      tactics: finalResult.skillScores.tactics,
      opening: finalResult.skillScores.openingSafety,
      strategy: finalResult.skillScores.tactics,
      endgame: finalResult.skillScores.endgame,
    };
    const strongest = finalResult.strongestPillar ?? 'tactics';
    const weakest = finalResult.weakestPillar ?? 'endgame';

    return (
      <div className="flex w-full items-center justify-center px-2 py-4 sm:px-4 sm:py-6 text-slate-100">
        <div className="w-full max-w-4xl rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 p-6 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-sm sm:p-8">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <img
                src="/assets/icons/duckchess-logo.png"
                alt="DuckChess"
                className="h-8 w-8 object-contain"
              />
              <span className="font-display text-xs font-extrabold tracking-wide text-white">
                DuckChess · Định vị trình độ hoàn tất ({user?.displayName ?? 'Kỳ thủ'})
              </span>
            </div>
          </div>

          {/* Hero Elo & Confidence Badge */}
          <div className="text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/25 bg-[#E58F2A]/20 text-[#F5C563]">
              <GameIcon name="laurel-crown" className="h-8 w-8 text-[#F5C563]" />
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#81B64C]/35 bg-[#81B64C]/18 px-3.5 py-1 text-xs font-bold text-[#9fd367]">
              Báo Cáo Chẩn Đoán Năng Lực Cờ Vua Đa Chiều
            </span>
            <div className="mt-3 flex flex-wrap items-baseline justify-center gap-2">
              <h2 className="font-display text-4xl font-black tracking-tight tabular-nums text-white sm:text-5xl">
                {finalResult.estimatedElo} <span className="text-[#F5C563]">Elo</span>
              </h2>
              <span className="rounded-xl border border-slate-400/[0.16] bg-[#0E121B] px-2.5 py-1 font-display text-sm font-bold tabular-nums text-slate-300">
                ±{rd}
              </span>
            </div>
            <p className="mt-1.5 font-display text-xs font-bold tabular-nums text-[#38BDF8]">
              Khoảng thực lực: {ciLow} – {ciHigh} Elo · {confLabel}
            </p>
            <p className="mt-1 text-sm font-extrabold text-slate-200">
              Hạng định vị: <span className="font-display text-[#F5C563]">{finalResult.tierLabelVi}</span>
            </p>
          </div>

          {/* 5-Pillar SVG Pentagon Radar Chart + 5 Color-Coded Skill Progress Bars */}
          <div className="mt-6 grid items-center gap-5 rounded-2xl border border-slate-400/[0.16] bg-[#0E121B] p-5 shadow-inner md:grid-cols-12">
            <div className="md:col-span-5">
              <div className="mb-1 text-center font-display text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Bản đồ 5 trụ cột tư duy
              </div>
              <PillarPentagonRadar scores={pillarScores} />
            </div>

            <div className="space-y-3 md:col-span-7">
              {RADAR_PILLARS.map((pillar) => {
                const meta = ELO_PILLAR_META[pillar];
                const val = pillarScores[pillar];
                const isBest = pillar === strongest;
                const isWeak = pillar === weakest;

                return (
                  <div key={pillar} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-bold text-slate-200">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: meta.colorHex }}
                        />
                        <span>{meta.labelVi}</span>
                        {isBest && (
                          <span className="rounded bg-[#81B64C]/20 px-1.5 py-0.5 text-[10px] font-extrabold text-[#9fd367]">
                            Mạnh nhất
                          </span>
                        )}
                        {isWeak && (
                          <span className="rounded bg-[#E58F2A]/20 px-1.5 py-0.5 text-[10px] font-extrabold text-[#F5C563]">
                            Cần bồi đắp
                          </span>
                        )}
                      </div>
                      <span className="font-display font-extrabold tabular-nums text-white">
                        {val}/100
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full border border-white/[0.06] bg-[#171C28]">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${val}%`,
                          backgroundColor: meta.colorHex,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2 Insight Cards: Strength & Blind Spot */}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#81B64C]/35 bg-[#81B64C]/[0.08] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-display text-xs font-extrabold text-[#9fd367]">
                  <GameIcon name="biceps" className="h-4 w-4 text-[#81B64C]" />
                  <span>Điểm mạnh nổi bật</span>
                </span>
                <span className="rounded-lg border border-slate-400/[0.16] bg-[#0E121B] px-2 py-0.5 text-[11px] font-bold text-slate-200">
                  {ELO_PILLAR_META[strongest].shortVi}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-200">
                {finalResult.strengthNoteVi ?? ELO_PILLAR_META[strongest].strengthTextVi}
              </p>
            </div>

            <div className="rounded-2xl border border-amber-400/35 bg-amber-500/[0.08] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-display text-xs font-extrabold text-[#F5C563]">
                  <GameIcon name="target-arrows" className="h-4 w-4 text-[#F5C563]" />
                  <span>Điểm cần bồi đắp</span>
                </span>
                <span className="rounded-lg border border-slate-400/[0.16] bg-[#0E121B] px-2 py-0.5 text-[11px] font-bold text-slate-200">
                  {ELO_PILLAR_META[weakest].shortVi}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-200">
                {finalResult.blindSpotNoteVi ?? ELO_PILLAR_META[weakest].blindSpotTextVi}
              </p>
            </div>
          </div>

          {/* Summary & 3-Step Recommended Action Plan */}
          <div className="mt-5 rounded-2xl border border-slate-400/[0.16] bg-[#0E121B] p-4 shadow-inner">
            <p className="text-xs leading-relaxed text-slate-300">{finalResult.summaryVi}</p>

            {finalResult.actionPlanVi && finalResult.actionPlanVi.length > 0 && (
              <div className="mt-4 border-t border-white/[0.07] pt-3.5">
                <div className="mb-2.5 flex items-center gap-1.5 font-display text-xs font-extrabold uppercase tracking-wider text-[#81B64C]">
                  <GameIcon name="bullseye" className="h-3.5 w-3.5" />
                  Kế hoạch 3 bước đề xuất cho bạn
                </div>
                <div className="space-y-2">
                  {finalResult.actionPlanVi.map((stepText, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2.5 rounded-xl border border-slate-400/[0.14] bg-[#171C28] px-3 py-2 text-xs leading-relaxed text-slate-200"
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#81B64C]/25 font-display text-[11px] font-extrabold tabular-nums text-[#9fd367]">
                        {idx + 1}
                      </span>
                      <span>{stepText}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Single Final Action Button (No Retake) */}
          <div className="mt-6">
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                applyEloTestResult(finalResult, Array.from(answeredIds));
                onFinished();
              }}
              className="btn-chess-primary w-full py-3.5 text-base"
            >
              <GameIcon name="sparkles" className="h-5 w-5" />
              Vào Lộ Trình Học Phù Hợp Ngay
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PHASE 2: 10-CHALLENGE ADAPTIVE BOARD
  // =========================================================================
  if (!currentQuestion) return null;

  const currentPillar = resolveQuestionPillar(currentQuestion);
  const pillarMeta = ELO_PILLAR_META[currentPillar];
  const questionNumber = Math.min(
    records.length + (stepFeedback ? 0 : 1),
    ELO_TEST_TOTAL_QUESTIONS,
  );

  const activeHighlights = hoveredSquare
    ? [hoveredSquare]
    : stepFeedback
      ? (currentQuestion.highlightSquares ?? [])
      : [];

  const coachMood = stepFeedback
    ? stepFeedback.isCorrect
      ? 'celebrate'
      : 'warning'
    : secondChanceMessageVi
      ? 'warning'
      : transitionMessageVi
        ? 'happy'
        : 'thinking';

  const coachTitle = stepFeedback
    ? 'Nhận xét của Gia sư'
    : transitionMessageVi
      ? 'Tính toán 2 bước'
      : secondChanceMessageVi
        ? 'Lượt suy nghĩ thứ 2'
        : hintLevel === 1
          ? 'Gợi ý 1/2: Chọn quân'
          : hintLevel === 2
            ? 'Gợi ý 2/2: Chỉ đường đi'
            : isMultiStepQuestion
              ? `Thử thách 2 nước · Bước ${subStep}/2`
              : 'Tìm nước đi tốt nhất';

  const coachMessageVi = stepFeedback
    ? stepFeedback.messageVi
    : transitionMessageVi
      ? transitionMessageVi
      : secondChanceMessageVi
        ? secondChanceMessageVi
        : hintLevel === 1
          ? activeHint1.speechVi
          : hintLevel === 2
            ? activeFullHintVi
            : activeBasePromptVi;

  return (
    <div className="w-full space-y-3 text-slate-100">
      {/* Prominent Escape & Start-From-Beginning Bar (persists while doing the 10 questions) */}
      <div className="mx-auto flex w-full max-w-[1860px] flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 px-3.5 py-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-sm">
        <button
          type="button"
          onClick={handleDeferNow}
          className="inline-flex items-center gap-2 rounded-xl border-2 border-[#F5C563] bg-[#E58F2A]/20 px-3.5 py-1.5 text-xs font-extrabold text-[#FDE68A] shadow-[0_2px_10px_rgba(245,197,99,0.18)] transition hover:bg-[#E58F2A]/32 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          Tôi chưa muốn làm ngay bây giờ
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden text-[11px] font-semibold text-slate-300 sm:inline">
            Tiến độ đang làm được giữ tạm trong phiên này nếu bạn lùi ra
          </span>
          <button
            type="button"
            onClick={handleChooseZeroTrack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#81B64C]/80 bg-[#81B64C]/18 px-3 py-1.5 text-xs font-extrabold text-[#c9f09f] transition hover:bg-[#81B64C]/30 hover:text-white"
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0" />
            Học từ đầu (400 Elo · Màn 1)
          </button>
        </div>
      </div>

      <div className="flex w-full max-w-[1860px] mx-auto flex-col items-center justify-center gap-5 lg:flex-row lg:items-stretch stage-layout-bars">
        {/* Left: Full-Viewport Eval Bar + Board */}
        <div className="flex flex-col items-center">
          <div className="mb-2 flex w-full flex-wrap items-center justify-between gap-2 pl-8 text-xs font-bold text-slate-300">
            <div className="flex items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-0.5 font-display text-[11px] font-extrabold tracking-wide"
                style={{
                  backgroundColor: `${pillarMeta.colorHex}22`,
                  color: pillarMeta.colorHex,
                }}
              >
                {pillarMeta.labelVi}
              </span>
              {isMultiStepQuestion && (
                <span className="rounded-lg border border-violet-400/25 bg-[#8B5CF6]/20 px-2 py-0.5 font-display text-[11px] font-extrabold text-[#DDD6FE]">
                  Tính 2 nước · Bước {subStep}/2
                </span>
              )}
            </div>

            <span className="rounded-lg border border-slate-400/[0.16] bg-[#0E121B] px-2.5 py-0.5 font-display text-[11px] font-extrabold tabular-nums text-[#F5C563] shadow-inner">
              Ước lượng: ~{catState.mu} ± {Math.round(catState.rd)} Elo
            </span>
          </div>

          <div className="flex items-stretch justify-center gap-2.5">
            <EvalBar
              evalCp={currentEvalCp}
              orientation={orientation}
              className="chess-eval-bar-height"
            />
            <InteractiveBoard
              fen={displayedBoardFen}
              orientation={orientation}
              interactive={!stepFeedback && !isTransitioningSubStep}
              lastMoveUci={
                stepFeedback
                  ? stepFeedback.isCorrect
                    ? (stepFeedback.playedUci ?? lastMoveUci)
                    : lastMoveUci
                  : lastMoveUci
              }
              hintPieceSquare={
                !stepFeedback && !isTransitioningSubStep && hintLevel >= 1
                  ? activeHint1.square
                  : null
              }
              highlightedSquares={activeHighlights}
              arrowUci={
                stepFeedback && !stepFeedback.isCorrect
                  ? (stepFeedback.solutionArrowUci ?? activeExpectedSolutions[0] ?? null)
                  : !stepFeedback && !isTransitioningSubStep && hintLevel >= 2
                    ? (activeExpectedSolutions[0] ?? null)
                    : null
              }
              solvedCelebration={solvedCelebration}
              onAttemptMove={handleAttemptMove}
              useViewportSizing
            />
          </div>
        </div>

        {/* Right: Matched-Height Chess.com Side Panel */}
        <div className="flex shrink-0 flex-col justify-between rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-sm chess-panel-height chess-side-panel lg:mt-6 overflow-visible">
          <div>
            {/* Panel Header — No Title Spoiler Before Step Completion! */}
            <div className="space-y-2.5 rounded-t-2xl border-b border-white/[0.07] bg-gradient-to-r from-[#1D2436] via-[#181E2D] to-[#141925] px-4 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-display text-[11px] font-bold uppercase tracking-wider text-[#81B64C]">
                  Bước 2/2 · Định Vị Elo Thích Ứng
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-slate-400/[0.16] bg-[#0E121B] px-2 py-0.5 font-display text-[11px] font-bold tabular-nums text-slate-300">
                    ~{currentQuestion.difficultyElo} Elo
                  </span>
                </div>
              </div>

              <div className="font-display text-sm font-extrabold tracking-wide text-white tabular-nums">
                Câu {questionNumber} / {ELO_TEST_TOTAL_QUESTIONS} ·{' '}
                {stepFeedback ? (
                  <span className="text-[#F5C563]">{currentQuestion.titleVi}</span>
                ) : (
                  <span style={{ color: pillarMeta.colorHex }}>{pillarMeta.labelVi}</span>
                )}
              </div>

              {/* 10-Dot Segmented Progress Bar */}
              <div className="grid grid-cols-10 gap-1 pt-0.5">
                {Array.from({ length: ELO_TEST_TOTAL_QUESTIONS }).map((_, idx) => {
                  const rec = records[idx];
                  let color = 'bg-[#0E121B] ring-1 ring-inset ring-slate-400/[0.18]';
                  if (rec) {
                    color = !rec.isCorrect
                      ? 'bg-[#FA412D]'
                      : rec.hintLevelUsed === 2
                        ? 'bg-[#38BDF8]'
                        : 'bg-[#81B64C]';
                  } else if (idx === records.length) {
                    color = 'bg-[#F5C563]';
                  }
                  return <div key={idx} className={`h-2 rounded-full transition-colors ${color}`} />;
                })}
              </div>
            </div>

            {/* Coach Bubble Body */}
            <div className="space-y-3.5 p-4 overflow-visible">
              <CoachDialogCard
                title={coachTitle}
                mood={coachMood}
                messageVi={coachMessageVi}
                onHoverSquare={setHoveredSquare}
              />

              {!stepFeedback && triesOnCurrentStep === 1 && (
                <div className="flex items-center gap-2 rounded-lg border border-[#F5C563]/40 bg-[#E58F2A]/12 px-3 py-2 text-xs font-bold text-[#F5C563]">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  Cơ hội thứ 2 đang bật — hãy bình tĩnh kiểm tra lại hoặc dùng Gợi ý nhẹ!
                </div>
              )}

              {!stepFeedback && hintLevel >= 1 && (
                <div
                  className={`rounded-lg border p-3 text-xs leading-relaxed ${
                    hintLevel === 1
                      ? 'border-[#38BDF8]/45 bg-[#38BDF8]/12 text-[#BAE6FD]'
                      : 'border-[#E58F2A]/40 bg-[#E58F2A]/10 text-[#F5C563]'
                  }`}
                >
                  {hintLevel === 1 ? (
                    <span className="inline-flex items-start gap-1.5">
                      <GameIcon name="light-bulb" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
                      <span>
                        <strong>Gợi ý 1/2 (Hỗ trợ nhẹ):</strong> {activeHint1.speechVi}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-start gap-1.5">
                      <GameIcon name="target-arrows" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F5C563]" />
                      <span>
                        <strong>Gợi ý 2/2 (Học bài — không cộng Elo):</strong> {activeFullHintVi}
                      </span>
                    </span>
                  )}
                </div>
              )}

              {stepFeedback && (
                <div
                  className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-bold ${
                    stepFeedback.isCorrect
                      ? stepFeedback.usedFullHintArrow
                        ? 'border-[#38BDF8]/45 bg-[#38BDF8]/15 text-[#BAE6FD]'
                        : 'border-[#81B64C]/50 bg-[#81B64C]/15 text-[#b7e488]'
                      : 'border-[#FA412D]/45 bg-[#FA412D]/15 text-[#ff8d80]'
                  }`}
                >
                  {stepFeedback.isCorrect ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      {stepFeedback.usedFullHintArrow
                        ? 'Đã hoàn thành theo mũi tên hướng dẫn (không cộng lạm phát Elo).'
                        : 'Chính xác! Hệ thống đã cập nhật ước lượng & điều chỉnh độ khó câu kế tiếp.'}
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4 shrink-0" />
                      Đã ghi nhận — mũi tên vàng trên bàn cờ là đáp án chuẩn cho thế cờ này.
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Panel Footer Controls */}
          <div className="space-y-2 rounded-b-2xl border-t border-white/[0.07] bg-[#121621]/95 p-4">
            {!stepFeedback ? (
              <>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={isTransitioningSubStep}
                    onClick={handleHintClick}
                    className={`btn-chess-secondary flex-1 text-xs ${
                      hintLevel === 1 ? 'ring-1 ring-[#38BDF8]/70 text-[#BAE6FD]' : ''
                    }`}
                  >
                    <HelpCircle
                      className={`h-4 w-4 ${hintLevel === 1 ? 'text-[#38BDF8]' : 'text-[#F5C563]'}`}
                    />
                    {hintLevel === 0
                      ? 'Gợi ý (1/2)'
                      : hintLevel === 1
                        ? 'Gợi ý 2 (Xem mũi tên)'
                        : 'Nghe lại gợi ý'}
                  </button>
                  <button
                    type="button"
                    disabled={isTransitioningSubStep}
                    onClick={() => concludeQuestion({ solved: false, skipped: true })}
                    className="btn-chess-secondary flex-1 text-xs"
                  >
                    <SkipForward className="h-4 w-4" />
                    Bỏ qua câu này
                  </button>
                </div>
                <p className="text-center text-[11px] text-slate-400">
                  Gợi ý 1: Hỗ trợ nhẹ · Gợi ý 2: Xem mũi tên học bài, không cộng Elo
                </p>
              </>
            ) : (
              <button type="button" onClick={handleNext} className="btn-chess-primary w-full py-3">
                {records.length >= ELO_TEST_TOTAL_QUESTIONS
                  ? 'Xem Báo Cáo Chẩn Đoán Elo & Lộ Trình'
                  : 'Sang thử thách tiếp theo'}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
