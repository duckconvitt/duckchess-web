import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import type { MoveQuality } from '@/shared/types';
import { PIECE_VALUE_CP } from '../chess/boardUtils';

export interface GenuineSacrifice {
  kind: 'direct' | 'indirect';
  sacrificedPiece: 'n' | 'b' | 'r' | 'q';
  sacrificedSquare: Square;
  netSacrificeCp: number;
}

export interface ClassifyMoveV2Input {
  inBook: boolean;
  isCheckmate: boolean;
  playedUci: string;
  bestUci: string;
  cpLoss: number;
  beforeWinPctPov: number;
  priorWinPctPov?: number;
  bestWinPctPov: number;
  playedWinPctPov: number;
  secondBestWinPctPov: number | null;
  secondBestMateInPov?: number | null;
  bestMateInPov?: number | null;
  legalMoveCount: number;
  sacrifice: GenuineSacrifice | null;
  playedMateInPov: number | null;
  preMaterialLeadPovCp: number;
  hadNonSacMateIn1: boolean;
  isRoutineRecapture: boolean;
  isUndefendedFreeCapture: boolean;
  isUnderpromotion: boolean;
  hasFailingAlternativeCapture: boolean;
  prevOppEpLost?: number;
  bestMoveIsTacticalShot?: boolean;
}

export function mateMovesToWhiteCp(mateMovesWhite: number): number {
  return mateMovesWhite > 0
    ? 90000 - Math.min(80, mateMovesWhite) * 100
    : -90000 + Math.min(80, Math.abs(mateMovesWhite)) * 100;
}

export function winPctFromCp(cp: number): number {
  if (Math.abs(cp) >= 50000) return cp > 0 ? 99.9 : 0.1;
  const clamped = Math.max(-4000, Math.min(4000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00345 * clamped)) - 1);
}

/**
 * Recursive legal Static Exchange Evaluation (SEE) on `sq` for `chess.turn()`.
 */
export function seeGain(chess: Chess, sq: Square, depth = 0): number {
  if (depth >= 8 || !chess.isAttacked(sq, chess.turn())) return 0;
  const captures = chess
    .moves({ verbose: true })
    .filter((m) => m.to === sq && Boolean(m.captured) && (!m.promotion || m.promotion === 'q'))
    .sort((a, b) => PIECE_VALUE_CP[a.piece] - PIECE_VALUE_CP[b.piece]);

  if (captures.length === 0) return 0;

  let best = 0;
  const limit = Math.min(captures.length, 2);
  for (let i = 0; i < limit; i += 1) {
    const move = captures[i];
    const capturedVal = move.captured ? PIECE_VALUE_CP[move.captured] : 0;
    const promoBonus = move.promotion === 'q' ? PIECE_VALUE_CP.q - PIECE_VALUE_CP.p : 0;
    chess.move(move);
    const gain = capturedVal + promoBonus - seeGain(chess, sq, depth + 1);
    chess.undo();
    if (gain > best) best = gain;
  }
  return best;
}

function isValuablePiece(piece: PieceSymbol): piece is 'n' | 'b' | 'r' | 'q' {
  return piece === 'n' || piece === 'b' || piece === 'r' || piece === 'q';
}

export function detectGenuineSacrifice(
  beforeChess: Chess,
  afterChess: Chess,
  playedMove: Move,
  prevMoverAfterChess?: Chess | null,
): GenuineSacrifice | null {
  if (afterChess.isCheckmate()) return null;
  const initGain = playedMove.captured ? PIECE_VALUE_CP[playedMove.captured] : 0;

  // Helper: rejects pseudo-sacrifices that are really 1-for-1 deflections/trades across two squares (e.g. 14. Ba3 Qxa3 15. Qxf6)
  const isImmediateTradeOrDeflection = (sacSq: Square, netSacCp: number): boolean => {
    const oppCaptures = afterChess
      .moves({ verbose: true })
      .filter((m) => m.to === sacSq && Boolean(m.captured))
      .sort((a, b) => PIECE_VALUE_CP[a.piece] - PIECE_VALUE_CP[b.piece]);
    if (oppCaptures.length === 0) return false;

    const sim = new Chess(afterChess.fen());
    sim.move(oppCaptures[0]);
    if (sim.isGameOver()) return false;

    let bestImmediateRecoveryCp = 0;
    for (const reply of sim.moves({ verbose: true })) {
      if (!reply.captured || reply.to === sacSq) continue;
      const capVal = PIECE_VALUE_CP[reply.captured];
      if (capVal < 280) continue;
      sim.move(reply);
      const netReplyGain = capVal - seeGain(sim, reply.to);
      sim.undo();
      if (netReplyGain > bestImmediateRecoveryCp) {
        bestImmediateRecoveryCp = netReplyGain;
      }
    }
    return netSacCp - bestImmediateRecoveryCp < 150;
  };

  // 1. Direct active sacrifice: moving a minor/major piece onto `playedMove.to` where opponent wins net >= 175cp
  if (
    playedMove.piece !== 'k' &&
    isValuablePiece(playedMove.piece) &&
    PIECE_VALUE_CP[playedMove.piece] >= 300
  ) {
    const afterSee = seeGain(afterChess, playedMove.to);
    const netSacCp = afterSee - initGain;
    if (
      afterSee >= 200 &&
      netSacCp >= 175 &&
      !isImmediateTradeOrDeflection(playedMove.to, netSacCp)
    ) {
      return {
        kind: 'direct',
        sacrificedPiece: playedMove.piece,
        sacrificedSquare: playedMove.to,
        netSacrificeCp: netSacCp,
      };
    }
  }

  // 2. Indirect / newly-exposed counter-sacrifice on `sq !== playedMove.to`
  const side = playedMove.color;
  const opp = side === 'w' ? 'b' : 'w';
  let bestIndirect: GenuineSacrifice | null = null;

  for (const row of afterChess.board()) {
    for (const cell of row) {
      if (
        !cell ||
        cell.color !== side ||
        cell.square === playedMove.to ||
        !isValuablePiece(cell.type)
      ) {
        continue;
      }
      const sq = cell.square;
      const afterLoss = seeGain(afterChess, sq);
      const netSacCp = afterLoss - initGain;
      if (afterLoss < 200 || netSacCp < 200) continue;

      // Reject standing offers left hanging from the mover's own previous turn (e.g. Re4 on 21...Rf8 after 20...Rxe4!!)
      if (prevMoverAfterChess) {
        const prevCell = prevMoverAfterChess.get(sq);
        if (
          prevCell &&
          prevCell.color === side &&
          prevCell.type === cell.type &&
          seeGain(prevMoverAfterChess, sq) >= 180
        ) {
          continue;
        }
      }

      let beforeLoss = 0;
      if (beforeChess.isAttacked(sq, opp)) {
        if (!beforeChess.inCheck()) {
          const parts = beforeChess.fen().split(' ');
          parts[1] = opp;
          parts[3] = '-';
          try {
            beforeLoss = seeGain(new Chess(parts.join(' ')), sq);
          } catch {
            beforeLoss = afterLoss;
          }
        } else {
          beforeLoss = afterLoss;
        }
      }

      const newlyExposedByMove = !beforeChess.inCheck() && beforeLoss + 40 < afterLoss;
      const hadSafeEscape =
        !newlyExposedByMove &&
        !beforeChess.inCheck() &&
        beforeChess.moves({ verbose: true }).some((m) => {
          if (m.from !== sq) return false;
          const mGain = m.captured ? PIECE_VALUE_CP[m.captured] : 0;
          beforeChess.move(m);
          const loss = seeGain(beforeChess, m.to) - mGain;
          beforeChess.undo();
          return loss < 150;
        });

      if (
        (newlyExposedByMove || hadSafeEscape) &&
        !isImmediateTradeOrDeflection(sq, netSacCp) &&
        (!bestIndirect || netSacCp > bestIndirect.netSacrificeCp)
      ) {
        bestIndirect = {
          kind: 'indirect',
          sacrificedPiece: cell.type,
          sacrificedSquare: sq,
          netSacrificeCp: netSacCp,
        };
      }
    }
  }

  return bestIndirect;
}

export function classifyChessComMoveV2(input: ClassifyMoveV2Input): MoveQuality {
  const epLost = Math.max(0, (input.bestWinPctPov - input.playedWinPctPov) / 100);
  if (input.inBook && epLost <= 0.05) return 'book';

  const minBeforeWinPct =
    input.priorWinPctPov !== undefined
      ? Math.min(input.beforeWinPctPov, input.priorWinPctPov)
      : input.beforeWinPctPov;

  const isSoundSacrifice =
    input.playedWinPctPov >= 50 || (minBeforeWinPct <= 22 && input.playedWinPctPov >= 44);

  const altForcesMate =
    input.secondBestMateInPov !== null &&
    input.secondBestMateInPov !== undefined &&
    input.secondBestMateInPov > 0;

  const isForcedMateSacrifice =
    input.playedMateInPov !== null &&
    input.playedMateInPov > 0 &&
    input.playedMateInPov <= 7 &&
    input.preMaterialLeadPovCp < 600 &&
    !input.hadNonSacMateIn1 &&
    !altForcesMate;

  const altAlreadyWinning =
    altForcesMate ||
    (!isForcedMateSacrifice &&
      input.secondBestWinPctPov !== null &&
      (input.sacrifice?.kind === 'indirect'
        ? input.secondBestWinPctPov >= 82
        : input.secondBestWinPctPov >= 92));

  const winCeilingOk =
    input.sacrifice?.kind === 'direct'
      ? input.beforeWinPctPov <= 94.5 || isForcedMateSacrifice
      : input.beforeWinPctPov <= 85 || isForcedMateSacrifice;

  if (
    !input.inBook &&
    !input.isCheckmate &&
    input.legalMoveCount > 1 &&
    input.sacrifice !== null &&
    epLost <= 0.022 &&
    (input.cpLoss <= 35 || isForcedMateSacrifice) &&
    isSoundSacrifice &&
    winCeilingOk &&
    !altAlreadyWinning
  ) {
    return 'brilliant';
  }

  const bypassGreatExclusion =
    input.sacrifice !== null ||
    input.isUnderpromotion ||
    (input.playedMateInPov !== null &&
      input.playedMateInPov > 0 &&
      input.playedMateInPov <= 5 &&
      input.hasFailingAlternativeCapture);

  const excludedFromGreat =
    (input.isRoutineRecapture || input.isUndefendedFreeCapture) && !bypassGreatExclusion;

  const greatSecondBestCap = input.isUnderpromotion ? 85 : 65;

  if (
    !input.inBook &&
    !input.isCheckmate &&
    epLost <= 0.012 &&
    input.legalMoveCount >= 2 &&
    input.playedWinPctPov >= 40 &&
    input.secondBestWinPctPov !== null &&
    input.playedWinPctPov - input.secondBestWinPctPov >= 15 &&
    input.secondBestWinPctPov < greatSecondBestCap &&
    !excludedFromGreat
  ) {
    return 'great';
  }

  const stillForcesMate = input.playedMateInPov !== null && input.playedMateInPov > 0;

  // Miss (✖ / Bỏ lỡ): missed forced mate or failed to punish opponent's error / tactical shot without collapsing into a lost state
  const missedForcedMate =
    !stillForcesMate &&
    input.bestMateInPov !== null &&
    input.bestMateInPov !== undefined &&
    input.bestMateInPov > 0 &&
    input.bestMateInPov <= 7 &&
    input.playedWinPctPov >= 42 &&
    epLost >= 0.06;

  const missedTacticalPunishment =
    !stillForcesMate &&
    epLost >= 0.08 &&
    input.playedWinPctPov >= 36 &&
    input.playedWinPctPov <= 65 &&
    input.bestWinPctPov >= 57 &&
    ((input.prevOppEpLost ?? 0) >= 0.075 || Boolean(input.bestMoveIsTacticalShot));

  if (missedForcedMate || missedTacticalPunishment) {
    return 'miss';
  }

  if (!stillForcesMate && input.playedWinPctPov < 98) {
    if (
      epLost > 0.2 ||
      (input.cpLoss >= 450 && input.playedWinPctPov < 85 && input.beforeWinPctPov >= 22)
    ) {
      return 'blunder';
    }
    if (
      (epLost > 0.105 && input.cpLoss >= 95) ||
      (input.cpLoss >= 180 && input.beforeWinPctPov >= 8 && epLost >= 0.035)
    ) {
      return 'mistake';
    }
    if (
      (epLost > 0.062 && input.cpLoss >= 68) ||
      (input.cpLoss >= 115 && input.beforeWinPctPov >= 10 && epLost >= 0.03)
    ) {
      return 'inaccuracy';
    }
  }

  if (input.playedUci === input.bestUci || (epLost <= 0.008 && input.cpLoss <= 15)) {
    return 'best';
  }
  if (epLost <= 0.062 || input.cpLoss < 68) return 'good';
  if (epLost <= 0.105) return 'inaccuracy';
  if (epLost <= 0.2) return 'mistake';
  return 'blunder';
}

export function computeMoveAccuracy(
  bestWinPctPov: number,
  playedWinPctPov: number,
  isExactBestOrBookOrBrilliant: boolean,
): number {
  if (isExactBestOrBookOrBrilliant || playedWinPctPov >= bestWinPctPov) return 100;
  const winDiffPct = Math.max(0, bestWinPctPov - playedWinPctPov);
  const raw = 103.1668 * Math.exp(-0.04354 * winDiffPct) - 3.1669 + 1.0;
  return Math.max(5, Math.min(100, Math.round(raw * 10) / 10));
}

export function computeGameAccuracy(
  whiteWinPcts: number[],
  sideItems: Array<{ plyIdx: number; acc: number }>,
): number {
  if (sideItems.length === 0) return 90;
  let weightedSum = 0;
  let weightTotal = 0;
  let invAccSum = 0;

  for (const item of sideItems) {
    const start = Math.max(0, item.plyIdx - 2);
    const end = Math.min(whiteWinPcts.length - 1, item.plyIdx + 2);
    const slice = whiteWinPcts.slice(start, end + 1);
    let stdDev = 0.5;
    if (slice.length >= 2) {
      const mean = slice.reduce((s, v) => s + v, 0) / slice.length;
      const variance = slice.reduce((s, v) => s + (v - mean) ** 2, 0) / slice.length;
      stdDev = Math.sqrt(variance);
    }
    const weight = Math.max(0.5, Math.min(12, stdDev));
    const safeAcc = Math.max(5, Math.min(100, item.acc));
    weightedSum += weight * safeAcc;
    weightTotal += weight;
    invAccSum += 1 / safeAcc;
  }

  const weightedMean = weightTotal > 0 ? weightedSum / weightTotal : 90;
  const harmonicMean = invAccSum > 0 ? sideItems.length / invAccSum : weightedMean;
  return Math.max(12, Math.min(99, Math.round((0.5 * weightedMean + 0.5 * harmonicMean) * 10) / 10));
}

export function estimateGamePerformanceElo(
  accuracy: number,
  playerElo?: number,
  opponentElo?: number,
): number {
  const validP = playerElo && Number.isFinite(playerElo) ? playerElo : undefined;
  const validO = opponentElo && Number.isFinite(opponentElo) ? opponentElo : undefined;
  const anchor = validP && validO ? validP * 0.7 + validO * 0.3 : validP ?? validO ?? 1000;
  const expectedAcc = Math.min(90, Math.max(55, 56 + (anchor - 400) * 0.019));
  const delta = accuracy - expectedAcc;
  const offset = delta >= 0 ? delta * 25 + Math.max(0, accuracy - 88) * 16 : delta * 20;
  return Math.max(250, Math.min(2850, Math.round((anchor + offset) / 50) * 50));
}
