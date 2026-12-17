import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  ArrowUpDown,
  Bot,
  Flag,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  Undo2,
} from 'lucide-react';
import { ChessPieceSvg } from '@/components/ChessPieces';
import { EvalBar } from '@/components/EvalBar';
import { HumanCoachHeader } from '@/components/HumanCoachHeader';
import { InteractiveBoard, type SolvedCelebration } from '@/components/InteractiveBoard';
import {
  applyUciMove,
  getKingSquare,
  getMaterialBalanceCp,
  moveToUci,
} from '@/core/chess/boardUtils';
import { prewarmLivePositionWithStockfish } from '@/core/chesscom/chessComService';
import { shouldCommentateLiveMatchMove } from '@/core/coach/coachCommentary';
import {
  analyzeMoveOffThread,
  chooseBotMoveOffThread,
  evaluateFenOffThread,
} from '@/core/engine/engineClient';
import { BOT_SPEED_MS } from '@/shared/constants';
import type { BotSpeed } from '@/shared/types';
import { useApp } from '@/state/AppContext';
import { playMoveSound } from '@/utils/chessSounds';
import { prefetchVietnameseTts, speakVietnamese, stopSpeech } from '@/utils/speech';

const ELO_PRESETS = [
  { label: '450 · Tập sự', value: 450 },
  { label: '750 · Cơ bản', value: 750 },
  { label: '1050 · Trung cấp', value: 1050 },
  { label: '1350 · Khá', value: 1350 },
  { label: '1600 · CLB', value: 1600 },
];

function buildSparringPgn(params: {
  whiteName: string;
  blackName: string;
  whiteElo: number;
  blackElo: number;
  result: '1-0' | '0-1' | '1/2-1/2';
  movesSan: string[];
}): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
  const headers = [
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
  const body = moveTokens.length > 0 ? `${moveTokens.join(' ')} ${params.result}` : params.result;
  return `${headers.join('\n')}\n\n${body}`;
}

export const SparringView: React.FC = () => {
  const {
    user,
    recordCompletedMatch,
    voiceGender,
    voiceRate,
    voiceVolume,
    voiceMuted,
  } = useApp();
  const [fen, setFen] = useState(new Chess().fen());
  const [moveHistorySan, setMoveHistorySan] = useState<string[]>([]);
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>('w');
  const [boardFlip, setBoardFlip] = useState(false);
  const [botElo, setBotElo] = useState<number>(750);
  const [botSpeed, setBotSpeed] = useState<BotSpeed>('natural');
  const [blunderShield, setBlunderShield] = useState(true);
  const [lastMoveUci, setLastMoveUci] = useState<string | null>(null);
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
    outcome: 'win' | 'loss';
    textVi: string;
  } | null>(null);

  const botTimerRef = useRef<number | null>(null);
  const matchSeqRef = useRef<number>(0);
  const recordedMatchRef = useRef<boolean>(false);
  const movesHistoryRef = useRef<string[]>([]);
  const [evalCp, setEvalCp] = useState<number>(0);
  const voiceRef = useRef({ voiceGender, voiceRate, voiceVolume, voiceMuted });
  voiceRef.current = { voiceGender, voiceRate, voiceVolume, voiceMuted };

  const recordSparringMatch = (
    outcome: 'win' | 'loss' | 'draw',
    movesSan: string[],
    side: 'w' | 'b' = playerColor,
  ) => {
    if (recordedMatchRef.current || movesSan.length === 0) return;
    recordedMatchRef.current = true;
    const result: '1-0' | '0-1' | '1/2-1/2' =
      outcome === 'draw'
        ? '1/2-1/2'
        : (outcome === 'win') === (side === 'w')
          ? '1-0'
          : '0-1';
    const playerName = user?.displayName ?? 'Bạn';
    const botName = `Bot Gia Sư (${botElo})`;
    const playerElo = user?.eloRating ?? 800;
    const whiteName = side === 'w' ? playerName : botName;
    const blackName = side === 'b' ? playerName : botName;
    const whiteElo = side === 'w' ? playerElo : botElo;
    const blackElo = side === 'b' ? playerElo : botElo;
    const pgn = buildSparringPgn({
      whiteName,
      blackName,
      whiteElo,
      blackElo,
      result,
      movesSan,
    });
    void recordCompletedMatch({
      mode: 'sparring',
      timeLabel: 'Đấu Bot',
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
  };

  const speakCoach = (text: string, queueIfSpeaking = true) => {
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

  const clearBotTimer = () => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
  };

  useEffect(() => () => clearBotTimer(), []);

  // Automatically read the initial Coach greeting when entering the "Đấu Bot" tab
  // (60ms timer cleanly deduplicates React StrictMode double-mount and ensures voice preferences are synced)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      speakCoach(coachMsg, false);
    }, 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pre-evaluate current position while it is the player's turn so mistake/blunder detection takes ~40ms!
  useEffect(() => {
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
  ) => {
    const checkChess = new Chess(currentFen);
    if (checkChess.isGameOver() || checkChess.turn() === activeSide) return;

    const seq = expectedSeq ?? ++matchSeqRef.current;
    setBotThinking(true);
    clearBotTimer();

    // Compute Bot move off the UI thread in parallel with natural pacing timer (0ms main-thread freeze!)
    const botComputePromise = chooseBotMoveOffThread(currentFen, botElo);
    const delayPromise = new Promise<void>((resolve) => {
      botTimerRef.current = window.setTimeout(() => {
        botTimerRef.current = null;
        resolve();
      }, BOT_SPEED_MS[botSpeed].delayMs);
    });

    Promise.all([botComputePromise, delayPromise])
      .then(([{ candidate, evalAfterCp }]) => {
        if (seq !== matchSeqRef.current) return;
        if (candidate) {
          const next = new Chess(currentFen);
          const moved = applyUciMove(next, candidate.uci);
          if (moved) {
            if (next.inCheck()) playMoveSound('check');
            else if (moved.san.startsWith('O-O')) playMoveSound('castle');
            else if (moved.captured) playMoveSound('capture');
            else playMoveSound('move');

            const updatedMoves = [...movesHistoryRef.current, moved.san];
            movesHistoryRef.current = updatedMoves;
            setFen(next.fen());
            setEvalCp(evalAfterCp);
            setMoveHistorySan(updatedMoves);
            setLastMoveUci(candidate.uci);

            if (next.isCheckmate()) {
              const msg =
                'Chiếu hết rồi! Đừng lo, hãy bấm "Ván mới" để rút kinh nghiệm từ ván đấu này nhé.';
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
            }
          }
        }
        setBotThinking(false);
      })
      .catch(() => {
        if (seq === matchSeqRef.current) {
          setBotThinking(false);
        }
      });
  };

  const resetGame = (color: 'w' | 'b' = playerColor) => {
    matchSeqRef.current += 1;
    recordedMatchRef.current = false;
    movesHistoryRef.current = [];
    clearBotTimer();
    stopSpeech();
    setBotThinking(false);
    setPendingBlunderWarning(null);
    setManualEndState(null);
    setSolvedCelebration(null);
    const fresh = new Chess().fen();
    setFen(fresh);
    setEvalCp(0);
    setMoveHistorySan([]);
    setLastMoveUci(null);
    setPlayerColor(color);
    setBoardFlip(false);
    setCoachMood('happy');
    const msg =
      color === 'w'
        ? 'Ván mới sẵn sàng! Bạn cầm Trắng — Gia sư chỉ bình luận khi có Nước Thiên Tài (!!), Sai Lầm (?) hoặc Sai Lầm Nghiêm Trọng (??).'
        : 'Ván mới sẵn sàng! Bạn cầm Đen — Gia sư chỉ bình luận khi có Nước Thiên Tài (!!), Sai Lầm (?) hoặc Sai Lầm Nghiêm Trọng (??).';
    setCoachMsg(msg);
    if (color === 'b') {
      triggerBotTurn(fresh, undefined, 'b');
    }
  };

  const handlePlayerMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (botThinking || pendingBlunderWarning || manualEndState) return;
    const chess = new Chess(fen);
    if (chess.turn() !== playerColor || chess.isGameOver()) return;

    const uci = `${from}${to}${promotion ?? ''}`;
    const fenBefore = fen;
    const historyBefore = [...movesHistoryRef.current];
    const moved = applyUciMove(chess, uci);
    if (!moved) return;

    // 1. Update board immediately on Frame 0 (<0.1ms) so piece glide runs at 144 FPS without waiting for engine!
    const nextFen = chess.fen();
    const seq = ++matchSeqRef.current;
    const nextMoves = [...historyBefore, moved.san];
    movesHistoryRef.current = nextMoves;
    setFen(nextFen);
    setMoveHistorySan(nextMoves);
    setLastMoveUci(moveToUci(moved));
    setSolvedCelebration(null);

    if (chess.isCheckmate()) {
      playMoveSound('success');
      setEvalCp(playerColor === 'w' ? 90000 : -90000);
      setCoachMood('celebrate');
      const winMsg = 'Xuất sắc! Bạn vừa chiếu hết Bot Gia Sư!';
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
      recordSparringMatch('win', nextMoves, playerColor);
      return;
    }

    if (chess.isDraw()) {
      setEvalCp(0);
      const drawMsg = 'Ván đấu hòa! Hai bên đã phòng thủ rất chặt chẽ.';
      setCoachMood('thinking');
      setCoachMsg(drawMsg);
      speakCoach(drawMsg, true);
      recordSparringMatch('draw', nextMoves, playerColor);
      return;
    }

    // 2. Run Coach move analysis on Coach Worker; if Blunder Shield is OFF, start Bot Worker immediately in parallel!
    setBotThinking(true);
    if (!blunderShield) {
      triggerBotTurn(nextFen, seq);
    }

    analyzeMoveOffThread(fenBefore, uci, nextFen)
      .then(({ analysis, evalAfterCp }) => {
        if (!blunderShield && seq !== matchSeqRef.current) {
          // Even if Bot already replied, still deliver important Brilliant/Mistake/Blunder commentary!
        } else if (seq === matchSeqRef.current) {
          setEvalCp(evalAfterCp);
        }

        if (analysis && (analysis.quality === 'blunder' || analysis.quality === 'mistake')) {
          setCoachMood('warning');
          setCoachMsg(analysis.coachSpeechVi);
          if (seq === matchSeqRef.current) {
            setSolvedCelebration({
              targetSquare: to,
              badgeKind: analysis.quality === 'blunder' ? 'blunder' : 'mistake',
              labelVi: analysis.quality === 'blunder' ? 'Sai lầm nghiêm trọng' : 'Sai lầm',
            });
          }
          // Speak blunder/mistake warning immediately (never wait behind stale previous speech!)
          speakCoach(analysis.coachSpeechVi, false);

          if (blunderShield && seq === matchSeqRef.current) {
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
          setCoachMood('celebrate');
          setCoachMsg(analysis.coachSpeechVi);
          if (seq === matchSeqRef.current) {
            setSolvedCelebration({
              targetSquare: to,
              badgeKind: 'brilliant',
              labelVi: 'Nước đi thiên tài!!',
            });
          }
          // Speak blunder/mistake warning immediately (never wait behind stale previous speech!)
          speakCoach(analysis.coachSpeechVi, false);
        }

        if (blunderShield && seq === matchSeqRef.current) {
          triggerBotTurn(nextFen, seq);
        }
      })
      .catch(() => {
        if (blunderShield && seq === matchSeqRef.current) {
          triggerBotTurn(nextFen, seq);
        }
      });
  };

  const movePairs = useMemo(() => {
    const pairs: Array<{ num: number; white: string; black?: string }> = [];
    for (let i = 0; i < moveHistorySan.length; i += 2) {
      pairs.push({
        num: i / 2 + 1,
        white: moveHistorySan[i],
        black: moveHistorySan[i + 1],
      });
    }
    return pairs;
  }, [moveHistorySan]);

  const chessState = new Chess(fen);
  const gameOverText = manualEndState
    ? manualEndState.textVi
    : chessState.isCheckmate()
      ? chessState.turn() === playerColor
        ? 'Bot thắng bằng Chiếu hết'
        : 'Bạn thắng bằng Chiếu hết!'
      : chessState.isDraw()
        ? 'Hòa cờ'
        : null;

  const playerMaterialLeadCp = useMemo(() => {
    try {
      const bal = getMaterialBalanceCp(new Chess(fen));
      return playerColor === 'w' ? bal : -bal;
    } catch {
      return 0;
    }
  }, [fen, playerColor]);

  const canClaimBotResign =
    !gameOverText &&
    !pendingBlunderWarning &&
    moveHistorySan.length >= 10 &&
    playerMaterialLeadCp >= 700;

  return (
    <div className="flex flex-col items-center justify-center gap-5 lg:flex-row lg:items-stretch stage-layout-bars">
      {/* Left: Full-Viewport EvalBar + PlayerBars + Chessboard */}
      <div className="flex flex-col items-center">
        {/* Top Player Bar */}
        <div className="mb-1.5 flex w-full items-center justify-between pl-8 text-xs font-bold text-[#EBEBEB]">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded bg-[#262421] p-1 border border-[#3B3936]">
              <ChessPieceSvg color={orientation === 'white' ? 'b' : 'w'} type="k" className="h-full w-full" />
            </div>
            <span>
              {orientation === 'white'
                ? playerColor === 'w'
                  ? `Bot Gia Sư (${botElo})`
                  : user?.displayName ?? 'Bạn'
                : playerColor === 'b'
                  ? `Bot Gia Sư (${botElo})`
                  : user?.displayName ?? 'Bạn'}
            </span>
            {botThinking && (
              <span className="rounded bg-[#81B64C]/20 px-2 py-0.5 text-[10px] text-[#9fd367]">
                Đang nghĩ...
              </span>
            )}
          </div>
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

        <div className="flex items-stretch justify-center gap-2.5">
          <EvalBar evalCp={evalCp} orientation={orientation} className="chess-eval-bar-height" />
          <InteractiveBoard
            fen={fen}
            orientation={orientation}
            interactive={!botThinking && !pendingBlunderWarning && !gameOverText}
            allowPremove={!pendingBlunderWarning && !gameOverText}
            playerColor={playerColor}
            onPremoveStateChange={setActivePremove}
            lastMoveUci={lastMoveUci}
            highlightedSquares={hoveredSquare ? [hoveredSquare] : []}
            solvedCelebration={solvedCelebration}
            onAttemptMove={handlePlayerMove}
            useViewportSizing
          />
        </div>

        {/* Bottom Player Bar */}
        <div className="mt-1.5 flex w-full items-center justify-between pl-8 text-xs font-bold text-[#EBEBEB]">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded bg-[#262421] p-1 border border-[#3B3936]">
              <ChessPieceSvg color={orientation === 'white' ? 'w' : 'b'} type="k" className="h-full w-full" />
            </div>
            <span>
              {orientation === 'white'
                ? playerColor === 'w'
                  ? user?.displayName ?? 'Bạn'
                  : `Bot Gia Sư (${botElo})`
                : playerColor === 'b'
                  ? user?.displayName ?? 'Bạn'
                  : `Bot Gia Sư (${botElo})`}
            </span>
          </div>
          <span className="font-mono text-[11px] text-[#8E8C88]">
            {moveHistorySan.length} nửa nước
          </span>
        </div>
      </div>

      {/* Right: Chess.com Control & Speaking Coach Panel */}
      <div className="flex shrink-0 flex-col rounded-xl border border-[#3B3936] bg-[#262421] shadow-2xl chess-panel-height chess-side-panel lg:my-8 overflow-visible">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-[#1E1D1A] bg-[#21201D] px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-white">
            <Bot className="h-4 w-4 text-[#81B64C]" />
            Đấu Với Bot Gia Sư
          </div>
          <button
            type="button"
            onClick={() => setBlunderShield((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
              blunderShield
                ? 'bg-[#81B64C]/25 text-[#a6dc70]'
                : 'bg-[#3C3A37] text-[#A7A6A2]'
            }`}
          >
            {blunderShield ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
            Khiên Gia Sư: {blunderShield ? 'BẬT' : 'TẮT'}
          </button>
        </div>

        {/* Speaking Human Coach with YouTube-style Avatar Volume + Nam/Nữ + 1.2x */}
        <div className="relative z-30 border-b border-[#1E1D1A] bg-[#262421] px-3.5 py-3 overflow-visible">
          <HumanCoachHeader
            messageVi={coachMsg}
            turnLabel={botThinking ? `Bot ${botElo} đang nghĩ...` : 'Gia sư Trực chiến · Giọng đọc AI'}
            turnColor={chessState.turn()}
            mood={coachMood}
            onHoverSquare={setHoveredSquare}
          />
        </div>

        <div className="flex flex-1 flex-col gap-3.5 p-4 min-h-0 overflow-hidden">
          {/* Bot Options */}
          <div className="grid grid-cols-2 gap-2.5 shrink-0">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#8E8C88]">Trình độ Bot</label>
              <select
                value={botElo}
                onChange={(e) => setBotElo(Number(e.target.value))}
                className="w-full rounded-lg border border-[#3B3936] bg-[#302E2B] px-2.5 py-2 text-xs font-bold text-white focus:border-[#81B64C] focus:outline-none"
              >
                {ELO_PRESETS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#8E8C88]">Tốc độ đi</label>
              <select
                value={botSpeed}
                onChange={(e) => setBotSpeed(e.target.value as BotSpeed)}
                className="w-full rounded-lg border border-[#3B3936] bg-[#302E2B] px-2.5 py-2 text-xs font-bold text-white focus:border-[#81B64C] focus:outline-none"
              >
                {(Object.keys(BOT_SPEED_MS) as BotSpeed[]).map((k) => (
                  <option key={k} value={k}>
                    {BOT_SPEED_MS[k].labelVi}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activePremove && (
            <div className="shrink-0 flex items-center justify-between rounded-lg border border-[#EB4436]/55 bg-[#EB4436]/15 px-3 py-2 text-xs font-bold text-[#ffb4ad]">
              <span>
                ⚡ Đã đặt nước đi trước: <span className="font-mono text-white">{activePremove.from} → {activePremove.to}</span>
              </span>
              <span className="text-[10px] text-[#ffb4ad]/80">Chuột phải / Esc để hủy</span>
            </div>
          )}

          {pendingBlunderWarning && (
            <div className="shrink-0 rounded-lg border border-[#E58F2A]/60 bg-[#E58F2A]/15 p-3">
              <div className="text-xs font-extrabold text-[#F5C563]">
                🛡️ Khiên Gia Sư phát hiện nước đi nguy hiểm!
              </div>
              <p className="mt-1 text-xs text-[#EBEBEB]">
                Rút lại nước vừa đi? Gợi ý tốt hơn:{' '}
                <span className="font-mono font-bold text-[#81B64C]">
                  {pendingBlunderWarning.bestSan}
                </span>
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    matchSeqRef.current += 1;
                    const restoredFen = pendingBlunderWarning.fenBefore;
                    movesHistoryRef.current = pendingBlunderWarning.historyBefore;
                    setFen(restoredFen);
                    setMoveHistorySan(pendingBlunderWarning.historyBefore);
                    setLastMoveUci(null);
                    setSolvedCelebration(null);
                    setPendingBlunderWarning(null);
                    setCoachMood('thinking');
                    evaluateFenOffThread(restoredFen).then(setEvalCp).catch(() => {});
                    // Keep active mistake/blunder voice playing without cutting it off
                  }}
                  className="btn-chess-primary flex-1 py-2 text-xs"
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
                  className="btn-chess-secondary py-2 text-xs"
                >
                  Giữ nguyên
                </button>
              </div>
            </div>
          )}

          {/* 2-Column PGN Move Sheet */}
          <div className="flex-1 min-h-[140px] overflow-y-auto rounded-lg border border-[#3B3936] bg-[#21201D] p-2">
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
                playMoveSound('success');
                const winText = `Bot Gia Sư (${botElo}) xin thua — Bạn thắng áp đảo!`;
                setManualEndState({ outcome: 'win', textVi: winText });
                setCoachMood('celebrate');
                setCoachMsg('Thế trận áp đảo hoàn toàn! Bot Gia Sư xin thua và ván đấu đã được lưu vào Hồ sơ.');
                recordSparringMatch('win', movesHistoryRef.current, playerColor);
              }}
              className="btn-chess-primary shrink-0 py-2 text-xs"
            >
              <Trophy className="h-3.5 w-3.5" />
              Hơn {(playerMaterialLeadCp / 100).toFixed(0)} điểm quân — Nhận Thắng!
            </button>
          )}

          {gameOverText && (
            <div className="shrink-0 rounded-lg border border-[#81B64C]/60 bg-[#81B64C]/15 p-3 text-center text-sm font-extrabold text-white">
              {gameOverText}
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex gap-2 rounded-b-xl border-t border-[#1E1D1A] bg-[#21201D] p-3.5">
          {!gameOverText && !pendingBlunderWarning && moveHistorySan.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                matchSeqRef.current += 1;
                clearBotTimer();
                setBotThinking(false);
                setManualEndState({
                  outcome: 'loss',
                  textVi: 'Bạn đã xin thua — Ván đấu đã lưu vào Lịch sử',
                });
                setCoachMood('thinking');
                setCoachMsg(
                  'Không sao cả! Bạn có thể vào Hồ sơ & Lịch sử đấu bấm "Đánh giá" để phân tích lại ván này nhé.',
                );
                recordSparringMatch('loss', movesHistoryRef.current, playerColor);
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
            onClick={() => resetGame(playerColor === 'w' ? 'b' : 'w')}
            className="btn-chess-secondary flex-1 text-xs"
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
  );
};
