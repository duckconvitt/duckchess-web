import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import type { MoveQuality } from '@/shared/types';
import { moveToUci, PIECE_VALUE_CP } from '../chess/boardUtils';

export interface GenuineSacrifice {
  kind: 'direct' | 'indirect';
  sacrificedPiece: 'n' | 'b' | 'r' | 'q';
  sacrificedSquare: Square;
  netSacrificeCp: number;
}

export interface TrickyTacticalSignals {
  wasInCheck: boolean;
  isPassiveRetreat: boolean;
  sameThreatAsBest: boolean;
  oppEatsMovedPieceForFree: boolean;
  oppBestIsTrivialEvasion: boolean;
  createsTacticalThreat: boolean;
  isKingZoneSacrificeOrCounterTrap: boolean;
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
  /** V3 Rating-Aware & Tricky (!?) Extensions */
  moverElo?: number;
  oppSharpness?: number;
  oppMateIn?: number | null;
  trickySignals?: TrickyTacticalSignals | null;
}

export function mateMovesToWhiteCp(mateMovesWhite: number): number {
  return mateMovesWhite > 0
    ? 90000 - Math.min(80, mateMovesWhite) * 100
    : -90000 + Math.min(80, Math.abs(mateMovesWhite)) * 100;
}

/**
 * Computes Chess.com rating-dependent leniency factor `L(elo)`:
 * - `L(1500) = 1.00` (neutral anchor when PGN omits Elo headers)
 * - `L(600)  = 1.18` (more forgiving for beginners; wider practical gambit window)
 * - `L(2250) = 0.85` (strict master thresholds)
 */
export function computeEloLeniency(moverElo?: number): number {
  if (!moverElo || !Number.isFinite(moverElo)) return 1.0;
  const clamped = Math.max(400, Math.min(3200, moverElo));
  if (clamped <= 1500) {
    return Math.min(1.12, 1.0 + ((1500 - clamped) / 900) * 0.11);
  }
  return Math.max(0.74, 1.0 - ((clamped - 1500) / 1500) * 0.26);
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
  nextMoverMove?: Move | null,
): GenuineSacrifice | null {
  if (afterChess.isCheckmate()) return null;
  const initGain = playedMove.captured ? PIECE_VALUE_CP[playedMove.captured] : 0;
  const side = playedMove.color;
  const opp = side === 'w' ? 'b' : 'w';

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
    return bestImmediateRecoveryCp > 0 && netSacCp - bestImmediateRecoveryCp < 115;
  };

  // Desperado guard: if a capturing piece on `playedMove.from` was ALREADY completely trapped with zero safe escapes,
  // grabbing a pawn before dying is desperado damage control rather than a voluntary Brilliant sacrifice.
  const isDesperadoTrappedOrigin = (): boolean => {
    if (!playedMove.captured || beforeChess.inCheck()) return false;
    if (!beforeChess.isAttacked(playedMove.from, opp)) return false;
    const pieceVal = PIECE_VALUE_CP[playedMove.piece];
    const originMoves = beforeChess
      .moves({ verbose: true })
      .filter((m) => m.from === playedMove.from);
    if (originMoves.length <= 1) return false;
    const hasSafeEscape = originMoves.some((m) => {
      const mGain = m.captured ? PIECE_VALUE_CP[m.captured] : 0;
      beforeChess.move(m);
      const netLoss = seeGain(beforeChess, m.to) - mGain;
      beforeChess.undo();
      return netLoss < pieceVal - 150;
    });
    return !hasSafeEscape;
  };

  // 1. Direct active sacrifice: moving a minor/major piece onto `playedMove.to` where opponent wins net >= 175cp
  if (
    playedMove.piece !== 'k' &&
    isValuablePiece(playedMove.piece) &&
    PIECE_VALUE_CP[playedMove.piece] >= 300
  ) {
    const afterSee = seeGain(afterChess, playedMove.to);
    const netSacCp = afterSee - initGain;
    // Direct sacrifice includes full piece sacrifices (>=175cp) AND classic minor-for-2-pawns sacrifices like Morphy's 10.Nxb5!! (>=115cp)
    if (
      afterSee >= 200 &&
      netSacCp >= 115 &&
      !isImmediateTradeOrDeflection(playedMove.to, netSacCp) &&
      !isDesperadoTrappedOrigin()
    ) {
      return {
        kind: 'direct',
        sacrificedPiece: playedMove.piece,
        sacrificedSquare: playedMove.to,
        netSacrificeCp: netSacCp,
      };
    }

    // Deferred Exchange / Queen Sacrifice (e.g. Morphy's 13.Rxd7!! Rxd7 14.Rd1! where SEE assumes immediate Bxg7/Bxd7 liquidation,
    // but the player sacrifices Rook/Queen for a minor piece and declines recapturing on `playedMove.to` on their next turn)
    const rawUpExchangeLoss = PIECE_VALUE_CP[playedMove.piece] - initGain;
    if (
      PIECE_VALUE_CP[playedMove.piece] >= 500 &&
      playedMove.captured &&
      rawUpExchangeLoss >= 170 &&
      afterChess.isAttacked(playedMove.to, opp) &&
      nextMoverMove &&
      nextMoverMove.to !== playedMove.to &&
      !isDesperadoTrappedOrigin()
    ) {
      return {
        kind: 'direct',
        sacrificedPiece: playedMove.piece,
        sacrificedSquare: playedMove.to,
        netSacrificeCp: rawUpExchangeLoss,
      };
    }
  }

  // 2. Indirect / newly-exposed counter-sacrifice on `sq !== playedMove.to`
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

      // Reject standing offers left hanging from the mover's own previous turn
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

/**
 * Extracts tactical & provocative trap signals for Chess.com's `Tricky (!?)` classification
 * using already-available `beforeChess`, `afterChess`, `playedMove`, and opponent's `oppBestUci`.
 */
export function extractTrickySignals(params: {
  beforeChess: Chess;
  afterChess: Chess;
  playedMove: Move;
  bestMoveUci: string;
  oppBestUci?: string | null;
}): TrickyTacticalSignals {
  const { beforeChess, afterChess, playedMove, bestMoveUci, oppBestUci } = params;
  const side = playedMove.color;
  const opp = side === 'w' ? 'b' : 'w';
  const wasInCheck = beforeChess.inCheck();

  const fromRank = Number(playedMove.from[1]) || 4;
  const toRank = Number(playedMove.to[1]) || 4;
  const rankDeltaPov = side === 'w' ? toRank - fromRank : fromRank - toRank;

  const isPassiveRetreat =
    rankDeltaPov < 0 &&
    !playedMove.captured &&
    !afterChess.inCheck() &&
    beforeChess.isAttacked(playedMove.from, opp);

  const bestTo = bestMoveUci.length >= 4 ? bestMoveUci.slice(2, 4) : '';
  const bestFromPiece =
    bestMoveUci.length >= 4 ? beforeChess.get(bestMoveUci.slice(0, 2) as Square) : null;
  const sameThreatAsBest =
    moveToUci(playedMove) !== bestMoveUci &&
    bestTo === playedMove.to &&
    bestFromPiece?.type === playedMove.piece;

  const initGain = playedMove.captured ? PIECE_VALUE_CP[playedMove.captured] : 0;
  const destSee = seeGain(afterChess, playedMove.to);
  const netLossOnDest = destSee - initGain;

  let oppBestFrom: Square | null = null;
  let oppBestTo = '';
  let oppBestPiece: PieceSymbol | null = null;
  if (oppBestUci && oppBestUci.length >= 4) {
    oppBestFrom = oppBestUci.slice(0, 2) as Square;
    oppBestTo = oppBestUci.slice(2, 4);
    oppBestPiece = afterChess.get(oppBestFrom)?.type ?? null;
  }

  // True when opponent's top move simply eats our moved minor/major piece for free (not a King-drag sacrifice)
  const oppEatsMovedPieceForFree =
    PIECE_VALUE_CP[playedMove.piece] >= 300 &&
    oppBestTo === playedMove.to &&
    oppBestPiece !== 'k' &&
    netLossOnDest >= 210;

  // Locate opponent's actual King square so king-zone threats respect O-O / O-O-O castling
  const kingTargets = new Set<string>();
  let oppKingFile = 'e';
  for (const row of afterChess.board()) {
    for (const cell of row) {
      if (cell && cell.color === opp && cell.type === 'k') {
        oppKingFile = cell.square[0];
        const kf = cell.square.charCodeAt(0);
        const kr = Number(cell.square[1]);
        for (let df = -1; df <= 1; df += 1) {
          for (let dr = -1; dr <= 1; dr += 1) {
            const fCode = kf + df;
            const rNum = kr + dr;
            if (fCode >= 97 && fCode <= 104 && rNum >= 1 && rNum <= 8) {
              kingTargets.add(`${String.fromCharCode(fCode)}${rNum}`);
            }
          }
        }
      }
    }
  }

  let oppBestIsTrivialEvasion = false;
  let attacksKingZone = afterChess.inCheck();
  let attacksImmobilizedValuablePiece = false;
  let attacksValuableOrKingZone = afterChess.inCheck() || Boolean(playedMove.promotion);

  if (!afterChess.isGameOver()) {
    // Flip turn on `afterChess` FEN to inspect squares & pieces newly threatened by `side`
    const parts = afterChess.fen().split(' ');
    parts[1] = side;
    parts[3] = '-';
    try {
      const moverView = new Chess(parts.join(' '));
      if (
        oppBestFrom &&
        oppBestPiece &&
        PIECE_VALUE_CP[oppBestPiece] >= 500 &&
        !beforeChess.isAttacked(oppBestFrom, side) &&
        moverView.isAttacked(oppBestFrom, side)
      ) {
        oppBestIsTrivialEvasion = true;
      }

      const nextAttacks = moverView.moves({ verbose: true });
      let valuableTargetsFromDest = 0;
      for (const m of nextAttacks) {
        if (m.san.includes('#')) {
          attacksKingZone = true;
          attacksValuableOrKingZone = true;
          break;
        }
        if (m.from === playedMove.to) {
          if (kingTargets.has(m.to)) {
            attacksKingZone = true;
            attacksValuableOrKingZone = true;
          } else if (m.captured && PIECE_VALUE_CP[m.captured] >= 300) {
            valuableTargetsFromDest += 1;
            attacksValuableOrKingZone = true;
            // Trapped corner Rook (e.g. Englund 5...Qxb2!? / Winawer Qxg2!?) or King-pinned piece with 0 legal escapes
            if (afterChess.moves({ square: m.to, verbose: true }).length === 0) {
              attacksImmobilizedValuablePiece = true;
            }
          }
        }
      }
      if (valuableTargetsFromDest >= 2) {
        attacksValuableOrKingZone = true;
      }
    } catch {
      // Ignore synthetic side-flip errors when opponent is already in check
      attacksKingZone = true;
      attacksValuableOrKingZone = true;
    }
  }

  // Check for pawn/minor gambit bait left en prise on `sq !== playedMove.to`:
  // Either newly left en prise by our move (e.g. Blackburne 3...Nd4!? abandoning e5)
  // OR left en prise while we counter-attack straight into the enemy King zone (e.g. Traxler 4...Bc5!? targeting f2).
  let beforeOppView: Chess | null = null;
  if (!beforeChess.inCheck()) {
    const bParts = beforeChess.fen().split(' ');
    bParts[1] = opp;
    bParts[3] = '-';
    try {
      beforeOppView = new Chess(bParts.join(' '));
    } catch {
      beforeOppView = null;
    }
  }

  let leavesGambitBait = false;
  for (const row of afterChess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== side || cell.square === playedMove.to || cell.type === 'k') {
        continue;
      }
      const afterBaitLoss = seeGain(afterChess, cell.square);
      if (afterBaitLoss < 85) continue;
      const beforeBaitLoss = beforeOppView ? seeGain(beforeOppView, cell.square) : afterBaitLoss;
      const newlyLeftEnPrise = beforeBaitLoss < 50;
      if (newlyLeftEnPrise || attacksKingZone) {
        leavesGambitBait = true;
        break;
      }
    }
    if (leavesGambitBait) break;
  }

  const isKingZoneSacrificeOrCounterTrap =
    (kingTargets.has(playedMove.to) && netLossOnDest >= 175 && oppBestPiece === 'k') ||
    (attacksKingZone &&
      oppKingFile !== 'e' &&
      rankDeltaPov > 0 &&
      !playedMove.captured &&
      PIECE_VALUE_CP[playedMove.piece] === 320) ||
    (attacksImmobilizedValuablePiece && rankDeltaPov > 0) ||
    (leavesGambitBait && attacksValuableOrKingZone && rankDeltaPov >= 0);

  return {
    wasInCheck,
    isPassiveRetreat,
    sameThreatAsBest,
    oppEatsMovedPieceForFree,
    oppBestIsTrivialEvasion,
    createsTacticalThreat: attacksValuableOrKingZone || leavesGambitBait,
    isKingZoneSacrificeOrCounterTrap,
  };
}

export function classifyChessComMoveV2(input: ClassifyMoveV2Input): MoveQuality {
  const L = computeEloLeniency(input.moverElo);
  const epLost = Math.max(0, (input.bestWinPctPov - input.playedWinPctPov) / 100);
  if (input.inBook) return 'book';
  if (input.isCheckmate || input.legalMoveCount <= 1) return 'best';

  const minBeforeWinPct =
    input.priorWinPctPov !== undefined
      ? Math.min(input.beforeWinPctPov, input.priorWinPctPov)
      : input.beforeWinPctPov;

  const isSoundSacrifice =
    input.playedWinPctPov >= 50 ||
    (input.playedWinPctPov >= 36 &&
      input.secondBestWinPctPov !== null &&
      input.playedWinPctPov - input.secondBestWinPctPov >= 12) ||
    (minBeforeWinPct <= 25 && input.playedWinPctPov >= 42);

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

  const isMajorQueenOrRookSac =
    input.sacrifice !== null &&
    (input.sacrifice.sacrificedPiece === 'q' || input.sacrifice.netSacrificeCp >= 400) &&
    input.preMaterialLeadPovCp < 400;

  const altAlreadyWinning =
    altForcesMate ||
    (!isForcedMateSacrifice &&
      input.secondBestWinPctPov !== null &&
      (input.sacrifice?.kind === 'indirect'
        ? input.secondBestWinPctPov >= (isMajorQueenOrRookSac ? 89 : 82)
        : input.secondBestWinPctPov >= 92));

  const winCeilingOk =
    input.sacrifice?.kind === 'direct'
      ? (input.beforeWinPctPov <= 95.3 && input.preMaterialLeadPovCp < 450) ||
        isForcedMateSacrifice
      : input.beforeWinPctPov <= (isMajorQueenOrRookSac ? 99.9 : 91) || isForcedMateSacrifice;

  const isDirectRoutineRecapture =
    input.isRoutineRecapture && input.sacrifice?.kind === 'direct';

  if (
    input.sacrifice !== null &&
    !isDirectRoutineRecapture &&
    !input.hadNonSacMateIn1 &&
    epLost <= Math.max(0.026, 0.024 * L) &&
    (input.cpLoss <= Math.max(30, Math.round(35 * L)) || isForcedMateSacrifice) &&
    isSoundSacrifice &&
    winCeilingOk &&
    !altAlreadyWinning
  ) {
    return 'brilliant';
  }

  const prevOppErr = input.prevOppEpLost ?? 0;
  const mySharpness =
    input.secondBestWinPctPov !== null
      ? input.playedWinPctPov - input.secondBestWinPctPov
      : 0;

  const soleForcedMateGreat =
    input.bestMateInPov !== null &&
    input.bestMateInPov !== undefined &&
    input.bestMateInPov >= 2 &&
    input.playedMateInPov !== null &&
    input.playedMateInPov > 0 &&
    !altForcesMate &&
    (input.secondBestWinPctPov ?? 100) < 72.5;

  const decisivePunishmentGreat =
    prevOppErr >= 0.085 &&
    minBeforeWinPct < 68 &&
    mySharpness >= 11 &&
    (input.secondBestWinPctPov ?? 100) < 72.5;

  const bypassGreatExclusion =
    decisivePunishmentGreat ||
    soleForcedMateGreat ||
    input.sacrifice !== null ||
    input.isUnderpromotion ||
    (input.playedMateInPov !== null &&
      input.playedMateInPov > 0 &&
      input.playedMateInPov <= 5 &&
      input.hasFailingAlternativeCapture);

  const excludedFromGreat =
    (input.isRoutineRecapture || input.isUndefendedFreeCapture) && !bypassGreatExclusion;

  const greatSecondBestCap = input.isUnderpromotion ? 85 : 72.5;
  const isOutcomeFlipGreat =
    input.beforeWinPctPov < 48 && input.playedWinPctPov >= 55 && mySharpness >= 11;

  if (
    epLost <= 0.012 &&
    input.legalMoveCount >= 2 &&
    input.playedWinPctPov >= 38 &&
    input.secondBestWinPctPov !== null &&
    (soleForcedMateGreat ||
      decisivePunishmentGreat ||
      ((mySharpness >= 15 || isOutcomeFlipGreat) &&
        input.secondBestWinPctPov < greatSecondBestCap)) &&
    !excludedFromGreat
  ) {
    return 'great';
  }

  const stillForcesMate = input.playedMateInPov !== null && input.playedMateInPov > 0;

  // Miss (✖ / Bỏ lỡ): missed short forced mate (M1..M3) or failed to punish opponent's immediate mistake/blunder
  const missedShortForcedMate =
    !stillForcesMate &&
    input.playedUci !== input.bestUci &&
    input.bestMateInPov !== null &&
    input.bestMateInPov !== undefined &&
    input.bestMateInPov >= 1 &&
    input.bestMateInPov <= 3;

  const missedLongerForcedMate =
    !stillForcesMate &&
    input.playedUci !== input.bestUci &&
    input.bestMateInPov !== null &&
    input.bestMateInPov !== undefined &&
    input.bestMateInPov >= 4 &&
    input.bestMateInPov <= 7 &&
    input.playedWinPctPov >= 42 &&
    input.playedWinPctPov <= 82 &&
    epLost >= 0.14;

  const bestUniqueness =
    input.secondBestWinPctPov !== null
      ? input.bestWinPctPov - input.secondBestWinPctPov
      : 0;

  const missedOpponentBlunderGift =
    !stillForcesMate &&
    input.playedUci !== input.bestUci &&
    prevOppErr >= 0.068 &&
    epLost >= 0.065 &&
    input.bestWinPctPov >= 46 &&
    (bestUniqueness >= 11.5 ||
      (Boolean(input.bestMoveIsTacticalShot) && bestUniqueness >= 6) ||
      (epLost >= prevOppErr * 0.55 &&
        epLost <= prevOppErr * 1.55 &&
        input.playedWinPctPov >= 34 &&
        input.playedWinPctPov <= 84));

  const missedTacticalPunishment =
    !stillForcesMate &&
    input.playedUci !== input.bestUci &&
    Boolean(input.bestMoveIsTacticalShot) &&
    epLost >= 0.08 &&
    epLost <= 0.24 &&
    input.playedWinPctPov >= 36 &&
    input.playedWinPctPov <= 65 &&
    input.bestWinPctPov >= 57;

  if (
    missedShortForcedMate ||
    missedLongerForcedMate ||
    missedOpponentBlunderGift ||
    missedTacticalPunishment
  ) {
    return 'miss';
  }

  // Exact Best Move check BEFORE Tricky — except sub-50% non-best piece sacrifices (e.g. Fishing Pole 5...h5!?)
  const isSub50SpeculativeSacrifice =
    input.playedUci !== input.bestUci &&
    input.sacrifice !== null &&
    input.playedWinPctPov < 49;
  if (
    input.playedUci === input.bestUci ||
    (epLost <= 0.0045 && input.cpLoss <= 8 && !isSub50SpeculativeSacrifice)
  ) {
    return 'best';
  }

  // Tricky (!? / Hiểm hóc): Practical opening/club gambit traps at non-master ratings
  const ts = input.trickySignals;
  const oppSharp = input.oppSharpness ?? 0;
  const opponentForcesMate =
    input.oppMateIn !== null && input.oppMateIn !== undefined && input.oppMateIn > 0;
  const effectiveElo = input.moverElo ?? 1350;

  if (
    effectiveElo <= 1600 &&
    !input.isRoutineRecapture &&
    !opponentForcesMate &&
    ts &&
    !ts.wasInCheck &&
    !ts.isPassiveRetreat &&
    !ts.sameThreatAsBest &&
    (epLost >= 0.009 || isSub50SpeculativeSacrifice) &&
    epLost <= 0.138 * L &&
    input.cpLoss <= Math.round(170 * L) &&
    input.playedWinPctPov >= 27 &&
    input.beforeWinPctPov <= 78
  ) {
    const speculativeGambitTrap =
      (input.sacrifice !== null || ts.isKingZoneSacrificeOrCounterTrap) &&
      (!ts.oppEatsMovedPieceForFree || oppSharp >= 8.5);

    if (speculativeGambitTrap) {
      return 'tricky';
    }
  }

  // Allowing a newly-created short forced mate (M1..M5) against oneself
  const alreadyBeingShortMated =
    input.bestMateInPov !== null &&
    input.bestMateInPov !== undefined &&
    input.bestMateInPov < 0 &&
    input.bestMateInPov >= -8;
  const allowsNewShortMate =
    !alreadyBeingShortMated &&
    input.oppMateIn !== null &&
    input.oppMateIn !== undefined &&
    input.oppMateIn >= 1 &&
    input.oppMateIn <= 5;

  if (allowsNewShortMate) {
    return input.beforeWinPctPov >= 28 ? 'blunder' : 'mistake';
  }

  // Decisively winning non-best moves (still forcing mate or keeping >= 91% Win%)
  if (stillForcesMate || input.playedWinPctPov >= 91) {
    if (stillForcesMate || (input.playedWinPctPov >= 92 && input.cpLoss <= 240)) {
      return 'excellent';
    }
    return 'good';
  }

  // Chess.com Blunder requires throwing away a playable/winning game (beforeWinPctPov >= 24)
  if (
    input.beforeWinPctPov >= 24 &&
    (epLost > 0.178 * L ||
      (epLost > 0.145 * L && input.cpLoss >= Math.round(180 * L)) ||
      (input.cpLoss >= Math.round(420 * L) && input.playedWinPctPov < 85))
  ) {
    return 'blunder';
  }

  // Tail-decompressed loss when defending a worse position (capped at Mistake, never Blunder)
  const defendingCplEp =
    input.beforeWinPctPov < 34 && input.cpLoss >= 65
      ? input.cpLoss /
        1250 /
        (1 + 0.16 * Math.min(8, Math.max(0, (44 - input.beforeWinPctPov) / 7)))
      : 0;
  const effectiveEp = Math.max(epLost, defendingCplEp);

  const mistakeEpThreshold = input.beforeWinPctPov < 34 ? 0.088 * L : 0.098 * L;
  if (
    effectiveEp > mistakeEpThreshold ||
    (input.cpLoss >= Math.round(150 * L) && epLost >= 0.032)
  ) {
    return 'mistake';
  }

  if (
    (input.beforeWinPctPov < 34 && effectiveEp > 0.056 * L) ||
    (epLost > 0.062 * L && input.cpLoss >= Math.round(68 * L)) ||
    (input.cpLoss >= Math.round(115 * L) && epLost >= 0.03 * L)
  ) {
    return 'inaccuracy';
  }

  if (epLost <= 0.022 * L && input.cpLoss <= Math.round(40 * L)) {
    return 'excellent';
  }

  return 'good';
}

export function computeMoveAccuracy(
  bestWinPctPov: number,
  playedWinPctPov: number,
  isExactBestOrBookOrBrilliant: boolean,
  cpLoss?: number,
  preAbsCp?: number,
): number {
  if (isExactBestOrBookOrBrilliant || playedWinPctPov >= bestWinPctPov) return 100;
  const winDiffPct = Math.max(0, bestWinPctPov - playedWinPctPov);
  if (cpLoss !== undefined && preAbsCp !== undefined) {
    const winAcc = 103.1668 * Math.exp(-0.068 * winDiffPct) - 3.1669 + 1.0;
    const preAbsPawns = Math.min(12, Math.abs(preAbsCp) / 100);
    const effPawns = (Math.max(0, cpLoss) / 100) / (1 + 0.35 * preAbsPawns);
    const cplAcc = 100 * Math.exp(-1.05 * effPawns);
    const blended = 0.65 * winAcc + 0.35 * cplAcc;
    return Math.max(10, Math.min(100, Math.round(blended * 10) / 10));
  }
  const raw = 103.1668 * Math.exp(-0.052 * winDiffPct) - 3.1669 + 1.0;
  return Math.max(10, Math.min(100, Math.round(raw * 10) / 10));
}

export function computeGameAccuracy(
  _whiteWinPcts: number[],
  sideItems: Array<{ plyIdx: number; acc: number; isBook?: boolean }>,
): number {
  if (sideItems.length === 0) return 90;
  // Chess.com CAPS2 excludes Opening Book plies unless every move played by that side was Book
  const nonBookItems = sideItems.filter((it) => !it.isBook);
  if (nonBookItems.length === 0) return 98.5;

  let accSum = 0;
  let invAccSum = 0;

  for (const item of nonBookItems) {
    const safeAcc = Math.max(10, Math.min(100, item.acc));
    accSum += safeAcc;
    invAccSum += 1 / safeAcc;
  }

  const arithmeticMean = accSum / nonBookItems.length;
  const harmonicMean = invAccSum > 0 ? nonBookItems.length / invAccSum : arithmeticMean;
  return Math.max(
    12,
    Math.min(99.4, Math.round((0.85 * arithmeticMean + 0.15 * harmonicMean) * 10) / 10),
  );
}

export function estimateGamePerformanceElo(
  accuracy: number,
  playerElo?: number,
  opponentElo?: number,
  outcomeScore?: number,
): number {
  const validP = playerElo && Number.isFinite(playerElo) ? playerElo : undefined;
  const validO = opponentElo && Number.isFinite(opponentElo) ? opponentElo : undefined;
  const anchor = validP && validO ? validP * 0.65 + validO * 0.35 : validP ?? validO ?? 1000;
  const expectedAcc = Math.min(93, Math.max(56, 73.5 + (anchor - 1000) * 0.007));
  const outcomeAdj =
    outcomeScore !== undefined && Number.isFinite(outcomeScore)
      ? (outcomeScore - 0.5) * 200
      : 0;
  const raw = anchor + (accuracy - expectedAcc) * 25 + outcomeAdj;
  return Math.max(100, Math.min(3550, Math.round(raw / 50) * 50));
}
