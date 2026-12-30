import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Play,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import { EvalBar } from '@/components/EvalBar';
import { GameIcon } from '@/components/GameIcon';
import { HumanCoachHeader } from '@/components/HumanCoachHeader';
import { InteractiveBoard, type SolvedCelebration } from '@/components/InteractiveBoard';
import { applyUciMove, FILES, getKingSquare, RANKS } from '@/core/chess/boardUtils';
import { chooseBotMoveOffThread, evaluateFenOffThread } from '@/core/engine/engineClient';
import { ENDGAME_DRILLS } from '@/data/endgameDrills';
import type { EndgameDrillEntry } from '@/shared/types';
import { useApp } from '@/state/AppContext';
import { playMoveSound, playStreakChime } from '@/utils/chessSounds';
import { speakVietnamese, stopSpeech } from '@/utils/speech';

type SkillSubTab = 'endgame' | 'coordinates';

const STANDARD_FEN = new Chess().fen();

function pickRandomSquare(exclude?: string | null): string {
  for (let tries = 0; tries < 8; tries += 1) {
    const f = FILES[Math.floor(Math.random() * 8)];
    const r = RANKS[Math.floor(Math.random() * 8)];
    const sq = `${f}${r}`;
    if (sq !== exclude) return sq;
  }
  return 'e4';
}

export const VisionAndEndgameSection: React.FC = () => {
  const {
    user,
    recordPracticeSession,
    voiceGender,
    voiceRate,
    voiceVolume,
    voiceMuted,
  } = useApp();

  const [subTab, setSubTab] = useState<SkillSubTab>('endgame');

  // ==================== 1. ENDGAME SPARRING STATE ====================
  const [selectedEndgameId, setSelectedEndgameId] = useState<string>(ENDGAME_DRILLS[0].id);
  const activeEndgame: EndgameDrillEntry = useMemo(
    () => ENDGAME_DRILLS.find((e) => e.id === selectedEndgameId) ?? ENDGAME_DRILLS[0],
    [selectedEndgameId],
  );
  const [egFen, setEgFen] = useState<string>(ENDGAME_DRILLS[0].fen);
  const [egLastUci, setEgLastUci] = useState<string | null>(null);
  const [egHintArrowUci, setEgHintArrowUci] = useState<string | null>(null);
  const [egPlayerMovesUsed, setEgPlayerMovesUsed] = useState<number>(0);
  const [egThinking, setEgThinking] = useState<boolean>(false);
  const [egStatus, setEgStatus] = useState<'playing' | 'won' | 'failed'>('playing');
  const [egCoachMsg, setEgCoachMsg] = useState<string>(ENDGAME_DRILLS[0].coachIntroVi);
  const [egCelebration, setEgCelebration] = useState<SolvedCelebration | null>(null);
  const [egEvalCp, setEgEvalCp] = useState<number>(0);
  const egUndoStackRef = useRef<Array<{ fen: string; movesUsed: number; lastUci: string | null }>>([]);
  const egSeqRef = useRef<number>(0);

  // ==================== 2. COORDINATE VISION 60S STATE ====================
  const [coordRunning, setCoordRunning] = useState<boolean>(false);
  const [coordFinished, setCoordFinished] = useState<boolean>(false);
  const [coordSecLeft, setCoordSecLeft] = useState<number>(60);
  const [coordTargetSq, setCoordTargetSq] = useState<string>('e4');
  const [coordScore, setCoordScore] = useState<number>(0);
  const [coordStreak, setCoordStreak] = useState<number>(0);
  const [coordMisses, setCoordMisses] = useState<number>(0);
  const [coordPerspective, setCoordPerspective] = useState<'white' | 'black' | 'mixed'>('white');
  const [coordActiveOrientation, setCoordActiveOrientation] = useState<'white' | 'black'>('white');
  const [coordBlindfold, setCoordBlindfold] = useState<boolean>(false);
  const [coordFlashSq, setCoordFlashSq] = useState<string | null>(null);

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

  const completedEndgamesSet = useMemo(
    () => new Set(user?.completedEndgameIds ?? []),
    [user?.completedEndgameIds],
  );

  const resetEndgameDrill = useCallback(
    (drill: EndgameDrillEntry) => {
      egSeqRef.current += 1;
      egUndoStackRef.current = [];
      setSelectedEndgameId(drill.id);
      setEgFen(drill.fen);
      setEgLastUci(null);
      setEgHintArrowUci(null);
      setEgPlayerMovesUsed(0);
      setEgThinking(false);
      setEgStatus('playing');
      setEgCelebration(null);
      setEgCoachMsg(drill.coachIntroVi);
      evaluateFenOffThread(drill.fen).then(setEgEvalCp).catch(() => {});
    },
    [],
  );

  const evaluateEndgameCompletion = (
    board: Chess,
    drill: EndgameDrillEntry,
    movesUsed: number,
    lastDestSq: string,
  ): 'continue' | 'won' | 'failed' => {
    if (drill.goalType === 'win') {
      if (board.isCheckmate() && board.turn() !== drill.playerSide) {
        playMoveSound('victory');
        setEgStatus('won');
        setEgCelebration({
          targetSquare: lastDestSq,
          xpGain: 30,
          isCheckmate: true,
          winnerKingSquare: getKingSquare(board, drill.playerSide) ?? undefined,
          loserKingSquare:
            getKingSquare(board, drill.playerSide === 'w' ? 'b' : 'w') ?? undefined,
          labelVi: 'Chiếu hết!',
        });
        const msg = `Chúc mừng! Bạn đã chinh phục bài tàn cuộc "${drill.titleVi}" trong ${movesUsed} nước!`;
        setEgCoachMsg(msg);
        speakCoach(msg);
        recordPracticeSession({
          mode: 'endgame',
          score: 10,
          puzzlesSolved: 1,
          endgameId: drill.id,
        });
        return 'won';
      }
      // Also award victory in King+Pawn promotion drills once promoted to Queen/Rook safely with overwhelming lead
      if (
        (drill.id === 'eg-kp-opposition' ||
          drill.id === 'eg-outside-passed-pawn' ||
          drill.id === 'eg-lucena-bridge') &&
        !board.isDraw()
      ) {
        let playerQueens = 0;
        for (const row of board.board()) {
          for (const cell of row) {
            if (cell && cell.color === drill.playerSide && cell.type === 'q') {
              playerQueens += 1;
            }
          }
        }
        if (playerQueens >= 1 && board.turn() === drill.playerSide) {
          playMoveSound('victory');
          setEgStatus('won');
          setEgCelebration({
            targetSquare: lastDestSq,
            xpGain: 30,
            badgeKind: 'brilliant',
            labelVi: 'Phong Hậu thắng!',
          });
          const msg = `Tuyệt vời! Bạn đã hộ tống Tốt phong Hậu thành công và làm chủ hoàn toàn bài "${drill.titleVi}"!`;
          setEgCoachMsg(msg);
          speakCoach(msg);
          recordPracticeSession({
            mode: 'endgame',
            score: 10,
            puzzlesSolved: 1,
            endgameId: drill.id,
          });
          return 'won';
        }
      }
      if (board.isDraw() || board.isStalemate()) {
        playMoveSound('wrong');
        setEgStatus('failed');
        const msg = board.isStalemate()
          ? 'Ôi, Hòa Pat (Stalemate) mất rồi! Hãy bấm "Đi lại 1 lượt" hoặc "Tập lại" để chừa ô thở cho Vua đối phương trước khi chiếu hết nhé.'
          : 'Thế cờ bị Hòa mất rồi! Hãy bấm Tập lại để giữ chặt lợi thế tàn cuộc nhé.';
        setEgCoachMsg(msg);
        speakCoach(msg);
        return 'failed';
      }
      return 'continue';
    }

    // `goalType === 'draw'` (e.g. Philidor Defense)
    if (board.isCheckmate() && board.turn() === drill.playerSide) {
      playMoveSound('defeat');
      setEgStatus('failed');
      const msg = 'Đối phương đã chiếu hết! Hãy giữ Xe phòng thủ ở hàng ngang số 3 cho tới khi Tốt đối phương dâng xuống hàng 6 nhé.';
      setEgCoachMsg(msg);
      speakCoach(msg);
      return 'failed';
    }
    if (board.isDraw() || movesUsed >= drill.targetMaxMoves) {
      playMoveSound('victory');
      setEgStatus('won');
      setEgCelebration({
        targetSquare: lastDestSq,
        xpGain: 30,
        badgeKind: 'brilliant',
        labelVi: 'Thủ hòa thành công!',
      });
      const msg = `Xuất sắc! Bạn đã phòng thủ chuẩn xác ${movesUsed} nước và cầm hòa thành công thế tàn cuộc "${drill.titleVi}"!`;
      setEgCoachMsg(msg);
      speakCoach(msg);
      recordPracticeSession({
        mode: 'endgame',
        score: 10,
        puzzlesSolved: 1,
        endgameId: drill.id,
      });
      return 'won';
    }
    return 'continue';
  };

  const handleEndgameMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (egThinking || egStatus !== 'playing') return;
    const c = new Chess(egFen);
    if (c.turn() !== activeEndgame.playerSide || c.isGameOver()) return;

    const prevSnap = {
      fen: egFen,
      movesUsed: egPlayerMovesUsed,
      lastUci: egLastUci,
    };
    const uci = `${from}${to}${promotion ?? ''}`;
    const moved = applyUciMove(c, uci);
    if (!moved) return;

    egUndoStackRef.current.push(prevSnap);
    const nextMovesUsed = egPlayerMovesUsed + 1;
    const nextFen = c.fen();
    setEgFen(nextFen);
    setEgLastUci(uci);
    setEgHintArrowUci(null);
    setEgPlayerMovesUsed(nextMovesUsed);

    if (evaluateEndgameCompletion(c, activeEndgame, nextMovesUsed, to) !== 'continue') {
      return;
    }

    const seq = ++egSeqRef.current;
    setEgThinking(true);
    chooseBotMoveOffThread(nextFen, 1900, 'solid')
      .then(({ candidate, evalAfterCp }) => {
        if (seq !== egSeqRef.current) return;
        setEgEvalCp(evalAfterCp);
        if (candidate) {
          const replyBoard = new Chess(nextFen);
          const botMoved = applyUciMove(replyBoard, candidate.uci);
          if (botMoved) {
            playMoveSound(
              replyBoard.inCheck()
                ? 'check'
                : botMoved.captured
                  ? 'capture'
                  : 'move',
            );
            setEgFen(replyBoard.fen());
            setEgLastUci(candidate.uci);
            evaluateEndgameCompletion(
              replyBoard,
              activeEndgame,
              nextMovesUsed,
              botMoved.to,
            );
          }
        }
        setEgThinking(false);
      })
      .catch(() => {
        if (seq === egSeqRef.current) setEgThinking(false);
      });
  };

  // ==================== COORDINATE VISION 60S TIMER ====================
  const scoreRef = useRef(0);
  scoreRef.current = coordScore;

  useEffect(() => {
    if (!coordRunning) return;
    const timer = window.setInterval(() => {
      setCoordSecLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setCoordRunning(false);
          setCoordFinished(true);
          playMoveSound('victory');
          recordPracticeSession({
            mode: 'coord_60s',
            score: scoreRef.current,
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [coordRunning, recordPracticeSession]);

  const startCoordinateRun = () => {
    stopSpeech();
    const orient =
      coordPerspective === 'mixed'
        ? Math.random() < 0.5
          ? 'white'
          : 'black'
        : coordPerspective;
    const firstSq = pickRandomSquare(null);
    setCoordActiveOrientation(orient);
    setCoordTargetSq(firstSq);
    setCoordScore(0);
    setCoordStreak(0);
    setCoordMisses(0);
    setCoordSecLeft(60);
    setCoordFinished(false);
    setCoordRunning(true);
    playMoveSound('gameStart');
  };

  const handleCoordinateSquareClick = (sq: Square) => {
    if (!coordRunning) return;
    setCoordFlashSq(sq);
    if (sq === coordTargetSq) {
      const nextScore = coordScore + 1;
      const nextStreak = coordStreak + 1;
      setCoordScore(nextScore);
      setCoordStreak(nextStreak);
      playStreakChime(nextStreak);
      if (coordPerspective === 'mixed') {
        setCoordActiveOrientation(Math.random() < 0.5 ? 'white' : 'black');
      }
      setCoordTargetSq(pickRandomSquare(sq));
    } else {
      playMoveSound('wrong');
      setCoordStreak(0);
      setCoordMisses((m) => m + 1);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-mode Switcher Pill */}
      <div className="mx-auto grid max-w-sm grid-cols-2 rounded-xl border border-[#32302C] bg-[#181715] p-1">
        <button
          type="button"
          data-testid="skill-tab-endgame"
          onClick={() => setSubTab('endgame')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-extrabold transition ${
            subTab === 'endgame'
              ? 'bg-[#81B64C] text-[#141E0D] shadow-sm'
              : 'text-[#A7A6A2] hover:text-white'
          }`}
        >
          <GameIcon name="chess-king" className="h-3.5 w-3.5" />
          <span>Tàn Cuộc (6 bài)</span>
        </button>
        <button
          type="button"
          data-testid="skill-tab-coordinates"
          onClick={() => setSubTab('coordinates')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-extrabold transition ${
            subTab === 'coordinates'
              ? 'bg-[#81B64C] text-[#141E0D] shadow-sm'
              : 'text-[#A7A6A2] hover:text-white'
          }`}
        >
          <GameIcon name="empty-chessboard" className="h-3.5 w-3.5" />
          <span>Tọa Độ 60 Giây</span>
        </button>
      </div>

      {subTab === 'endgame' ? (
        <div className="flex flex-col items-center justify-center gap-5 lg:flex-row lg:items-stretch stage-layout-bars">
          <div className="flex flex-col items-center">
            <div className="mb-1.5 flex w-full items-center justify-between pl-8 text-xs font-bold text-[#EBEBEB]">
              <span className="truncate font-extrabold text-white">
                {activeEndgame.titleVi}
              </span>
              <span className="rounded bg-[#262421] px-2 py-0.5 font-mono text-[11px] text-[#F5C563]">
                Nước {egPlayerMovesUsed}/{activeEndgame.targetMaxMoves}
              </span>
            </div>

            <div className="flex items-stretch justify-center gap-2.5">
              <EvalBar
                evalCp={egEvalCp}
                orientation={activeEndgame.playerSide === 'b' ? 'black' : 'white'}
                className="chess-eval-bar-height"
              />
              <InteractiveBoard
                fen={egFen}
                orientation={activeEndgame.playerSide === 'b' ? 'black' : 'white'}
                interactive={!egThinking && egStatus === 'playing'}
                lastMoveUci={egLastUci}
                arrowUci={egHintArrowUci}
                solvedCelebration={egCelebration}
                onAttemptMove={handleEndgameMove}
                useViewportSizing
              />
            </div>
          </div>

          <div className="flex shrink-0 flex-col rounded-xl border border-[#3B3936] bg-[#262421] shadow-2xl chess-panel-height chess-side-panel lg:my-8 overflow-visible">
            <div className="flex items-center justify-between rounded-t-xl border-b border-[#1E1D1A] bg-[#21201D] px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                <GameIcon name="crown" className="h-4 w-4 text-[#F5C563]" />
                Thực Chiến Tàn Cuộc Chuẩn
              </div>
              <span className="font-mono text-[11px] font-bold text-[#81B64C]">
                {completedEndgamesSet.size}/{ENDGAME_DRILLS.length} hoàn tất
              </span>
            </div>

            <div className="relative z-30 border-b border-[#1E1D1A] bg-[#262421] px-3.5 py-2.5 overflow-visible">
              <HumanCoachHeader
                messageVi={egCoachMsg}
                turnLabel={
                  egThinking
                    ? 'Máy phòng thủ Stockfish 19 đang đi...'
                    : activeEndgame.goalBadgeVi
                }
                turnColor={activeEndgame.playerSide}
                mood={
                  egStatus === 'won'
                    ? 'celebrate'
                    : egStatus === 'failed'
                      ? 'warning'
                      : 'thinking'
                }
              />
            </div>

            <div className="flex flex-1 flex-col gap-2.5 p-3.5 min-h-0 overflow-y-auto">
              <div className="space-y-1.5 shrink-0">
                {ENDGAME_DRILLS.map((eg) => {
                  const active = eg.id === activeEndgame.id;
                  const done = completedEndgamesSet.has(eg.id);
                  return (
                    <button
                      key={eg.id}
                      type="button"
                      data-testid={`endgame-card-${eg.id}`}
                      onClick={() => resetEndgameDrill(eg)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                        active
                          ? 'border-[#81B64C] bg-[#2D3227] text-white'
                          : 'border-[#34322F] bg-[#21201D] text-[#C8C6C1] hover:text-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-extrabold">{eg.titleVi}</div>
                        <div className="text-[10px] text-[#8E8C88]">
                          {eg.categoryLabelVi} · ~{eg.difficultyElo} Elo
                        </div>
                      </div>
                      {done ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#81B64C]" />
                      ) : (
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            eg.goalType === 'win'
                              ? 'bg-[#81B64C]/20 text-[#A6DC70]'
                              : 'bg-[#38BDF8]/20 text-[#BAE6FD]'
                          }`}
                        >
                          {eg.goalType === 'win' ? 'Thắng' : 'Thủ hòa'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-lg border border-[#3B3936] bg-[#21201D] p-2.5 space-y-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#F5C563]">
                  Chìa Khóa Kỹ Thuật Tàn Cuộc
                </p>
                {activeEndgame.keyTechniqueVi.map((tip, idx) => (
                  <p key={idx} className="text-[11px] leading-relaxed text-[#D4D2CE]">
                    • {tip}
                  </p>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-b-xl border-t border-[#1E1D1A] bg-[#21201D] p-3">
              <button
                type="button"
                disabled={egUndoStackRef.current.length === 0 || egThinking}
                onClick={() => {
                  const snap = egUndoStackRef.current.pop();
                  if (!snap) return;
                  egSeqRef.current += 1;
                  setEgThinking(false);
                  setEgStatus('playing');
                  setEgCelebration(null);
                  setEgFen(snap.fen);
                  setEgPlayerMovesUsed(snap.movesUsed);
                  setEgLastUci(snap.lastUci);
                }}
                className="btn-chess-secondary py-1.5 text-xs disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Đi lại
              </button>
              <button
                type="button"
                disabled={egThinking || egStatus !== 'playing'}
                onClick={async () => {
                  setEgCoachMsg(activeEndgame.hintVi);
                  speakCoach(activeEndgame.hintVi);
                  const { candidate } = await chooseBotMoveOffThread(egFen, 1950, 'solid');
                  if (candidate) setEgHintArrowUci(candidate.uci);
                }}
                className="btn-chess-secondary py-1.5 text-xs text-[#FFE29A] disabled:opacity-40"
              >
                <GameIcon name="light-bulb" className="h-3.5 w-3.5 text-[#F5C563]" />
                Gợi ý
              </button>
              <button
                type="button"
                onClick={() => resetEndgameDrill(activeEndgame)}
                className="btn-chess-primary py-1.5 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Tập lại
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* ==================== COORDINATE VISION 60S ARENA ==================== */
        <div className="flex flex-col items-center justify-center gap-5 lg:flex-row lg:items-stretch stage-layout-bars">
          <div className="relative flex flex-col items-center">
            <InteractiveBoard
              fen={STANDARD_FEN}
              orientation={coordActiveOrientation}
              interactive={false}
              hidePieces={coordBlindfold}
              highlightedSquares={coordFlashSq ? [coordFlashSq] : []}
              onRawSquareClick={handleCoordinateSquareClick}
              useViewportSizing
            />
            {!coordRunning && (
              <div className="absolute inset-0 z-20 flex items-center justify-center rounded-lg bg-[#12110F]/60 backdrop-blur-[2px]">
                <button
                  type="button"
                  onClick={startCoordinateRun}
                  className="btn-chess-primary px-5 py-3 text-sm shadow-2xl"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Bắt đầu bấm Tọa Độ 60s</span>
                </button>
              </div>
            )}
            {coordRunning && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                <div className="rounded-2xl border-2 border-[#F5C563]/80 bg-[#181715]/80 px-7 py-4 text-center shadow-[0_12px_32px_rgba(0,0,0,0.65)] backdrop-blur-[2px]">
                  <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#A7A6A2]">
                    Bấm ô tọa độ ({coordActiveOrientation === 'white' ? 'Góc Trắng' : 'Góc Đen'})
                  </div>
                  <div
                    data-testid="coord-target-square"
                    className="font-mono text-5xl sm:text-6xl font-black text-[#F5C563] drop-shadow"
                  >
                    {coordTargetSq}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-col justify-between rounded-xl border border-[#3B3936] bg-[#262421] p-4 shadow-2xl chess-side-panel lg:my-8 space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#3B3936] pb-3">
                <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                  <GameIcon name="bullseye" className="h-4 w-4 text-[#81B64C]" />
                  Phản Xạ Tọa Độ 60 Giây
                </div>
                <span className="inline-flex items-center gap-1.5 rounded bg-[#F5C563]/15 px-2 py-0.5 font-mono text-xs font-extrabold text-[#F5C563]">
                  <GameIcon name="trophy-cup" className="h-3.5 w-3.5 text-[#F5C563]" />
                  <span>Kỷ lục: {user?.coordBest60s ?? 0}</span>
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-[#3B3936] bg-[#21201D] p-3">
                  <div className="text-[10px] font-bold uppercase text-[#A7A6A2]">Thời gian</div>
                  <div className="mt-0.5 font-mono text-2xl font-black text-white">
                    {coordSecLeft}s
                  </div>
                </div>
                <div className="rounded-xl border border-[#3B3936] bg-[#21201D] p-3">
                  <div className="text-[10px] font-bold uppercase text-[#A7A6A2]">Điểm đúng</div>
                  <div className="mt-0.5 font-mono text-2xl font-black text-[#81B64C]">
                    {coordScore}
                  </div>
                </div>
                <div className="rounded-xl border border-[#3B3936] bg-[#21201D] p-3">
                  <div className="text-[10px] font-bold uppercase text-[#A7A6A2]">Chuỗi</div>
                  <div className="mt-0.5 font-mono text-2xl font-black text-[#F5C563]">
                    x{coordStreak}
                  </div>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-[#3B3936] bg-[#21201D] p-3">
                <div className="text-[11px] font-bold text-[#D4D2CE]">Góc nhìn bàn cờ</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'white', label: 'Trắng' },
                      { id: 'black', label: 'Đen' },
                      { id: 'mixed', label: 'Đảo ngẫu nhiên' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={coordRunning}
                      onClick={() => {
                        setCoordPerspective(opt.id);
                        if (opt.id !== 'mixed') setCoordActiveOrientation(opt.id);
                      }}
                      className={`rounded-lg border py-1.5 text-[11px] font-bold transition disabled:opacity-50 ${
                        coordPerspective === opt.id
                          ? 'border-[#81B64C] bg-[#81B64C]/20 text-white'
                          : 'border-[#3B3936] bg-[#262421] text-[#A7A6A2]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setCoordBlindfold((b) => !b)}
                  className="mt-2 flex w-full items-center justify-between rounded-lg border border-[#3B3936] bg-[#262421] px-3 py-2 text-xs font-bold text-[#D4D2CE] hover:text-white"
                >
                  <span className="inline-flex items-center gap-1.5">
                    {coordBlindfold ? (
                      <EyeOff className="h-3.5 w-3.5 text-[#F5C563]" />
                    ) : (
                      <Eye className="h-3.5 w-3.5 text-[#81B64C]" />
                    )}
                    Ẩn quân cờ (Bàn trống rèn trí nhớ không gian)
                  </span>
                  <span className="text-[11px] text-[#81B64C]">
                    {coordBlindfold ? 'ĐANG BẬT' : 'TẮT'}
                  </span>
                </button>
              </div>

              {coordFinished && (
                <div className="rounded-xl border border-[#81B64C]/60 bg-[#81B64C]/15 p-3 text-center space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-sm font-black text-white">
                    <GameIcon name="laurel-crown" className="h-5 w-5 text-[#F5C563]" />
                    <span>Kết quả: {coordScore} ô chính xác!</span>
                  </div>
                  <p className="text-xs text-[#D4D2CE]">
                    Độ chính xác:{' '}
                    {coordScore + coordMisses > 0
                      ? Math.round((coordScore / (coordScore + coordMisses)) * 100)
                      : 100}
                    % · Nhấn Bắt đầu để phá kỷ lục mới!
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              data-testid="coord-start-btn"
              onClick={startCoordinateRun}
              className="btn-chess-primary w-full py-3 text-sm"
            >
              <Play className="h-4 w-4 fill-current" />
              {coordRunning ? 'Chơi lại lượt 60s mới' : 'Bắt đầu Đua Tọa Độ 60 Giây'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
