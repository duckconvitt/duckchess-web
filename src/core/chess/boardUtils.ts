import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';

export const PIECE_VALUE_CP: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

export const PIECE_NAME_VI: Record<PieceSymbol, string> = {
  p: 'Tốt',
  n: 'Mã',
  b: 'Tượng',
  r: 'Xe',
  q: 'Hậu',
  k: 'Vua',
};

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export function parseUciMove(
  uci: string,
): { from: Square; to: Square; promotion?: PieceSymbol } | null {
  const clean = uci.trim().toLowerCase();
  if (clean.length < 4 || clean.length > 5) return null;
  const from = clean.slice(0, 2) as Square;
  const to = clean.slice(2, 4) as Square;
  const promotion = clean.length === 5 ? (clean[4] as PieceSymbol) : undefined;
  return { from, to, promotion };
}

export function moveToUci(move: Pick<Move, 'from' | 'to' | 'promotion'>): string {
  return `${move.from}${move.to}${move.promotion ?? ''}`;
}

export function getLegalTargetsFromSquare(
  chess: Chess,
  square: Square,
): {
  emptyTargets: Set<string>;
  captureTargets: Set<string>;
  castleRookTargets: Set<string>;
} {
  const emptyTargets = new Set<string>();
  const captureTargets = new Set<string>();
  const castleRookTargets = new Set<string>();
  const moves = chess.moves({ square, verbose: true });
  for (const m of moves) {
    if (m.captured || m.flags.includes('e')) {
      captureTargets.add(m.to);
    } else {
      emptyTargets.add(m.to);
    }
    if (m.flags.includes('k')) {
      castleRookTargets.add(m.color === 'w' ? 'h1' : 'h8');
    } else if (m.flags.includes('q')) {
      castleRookTargets.add(m.color === 'w' ? 'a1' : 'a8');
    }
  }
  return { emptyTargets, captureTargets, castleRookTargets };
}

/**
 * Translates Chess.com / Lichess "King onto own Rook" castling gesture
 * (e1->h1, e1->a1, e8->h8, e8->a8) into standard UCI castling targets
 * (e1->g1, e1->c1, e8->g8, e8->c8) when that castling move is currently legal.
 */
export function normalizeCastleTargetSquare(
  chess: Chess,
  from: Square,
  to: Square,
): Square {
  const piece = chess.get(from);
  if (!piece || piece.type !== 'k' || piece.color !== chess.turn()) {
    return to;
  }

  let expectedFlag: 'k' | 'q' | null = null;
  let normalizedDest: Square | null = null;

  if (piece.color === 'w' && from === 'e1') {
    if (to === 'h1') {
      expectedFlag = 'k';
      normalizedDest = 'g1';
    } else if (to === 'a1') {
      expectedFlag = 'q';
      normalizedDest = 'c1';
    }
  } else if (piece.color === 'b' && from === 'e8') {
    if (to === 'h8') {
      expectedFlag = 'k';
      normalizedDest = 'g8';
    } else if (to === 'a8') {
      expectedFlag = 'q';
      normalizedDest = 'c8';
    }
  }

  if (!expectedFlag || !normalizedDest) return to;

  const legalMoves = chess.moves({ square: from, verbose: true });
  const canCastle = legalMoves.some(
    (m) => m.flags.includes(expectedFlag!) && m.to === normalizedDest,
  );
  return canCastle ? normalizedDest : to;
}

/**
 * Returns the companion Rook movement for a standard King castling move
 * so InteractiveBoard can animate both King and Rook gliding simultaneously.
 */
export function getCompanionRookCastleMove(
  from: Square,
  to: Square,
): { rookFrom: Square; rookTo: Square } | null {
  if (from === 'e1' && to === 'g1') return { rookFrom: 'h1', rookTo: 'f1' };
  if (from === 'e1' && to === 'c1') return { rookFrom: 'a1', rookTo: 'd1' };
  if (from === 'e8' && to === 'g8') return { rookFrom: 'h8', rookTo: 'f8' };
  if (from === 'e8' && to === 'c8') return { rookFrom: 'a8', rookTo: 'd8' };
  return null;
}

function toSquareName(fileIdx: number, rankNum: number): Square | null {
  if (fileIdx < 0 || fileIdx > 7 || rankNum < 1 || rankNum > 8) return null;
  return `${FILES[fileIdx]}${rankNum}` as Square;
}

/**
 * Computes geometrically valid Chess.com/Lichess premove target squares for
 * a piece of `playerColor` on `square` while waiting for the opponent's turn.
 * Includes pawn diagonal pre-captures, sliding rays past current blockers,
 * and castling targets (both 2-square and King-onto-Rook) when FEN rights allow.
 */
export function getPremoveTargetsFromSquare(
  fen: string,
  square: Square,
  playerColor: Color,
): Set<string> {
  const targets = new Set<string>();
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return targets;
  }

  const piece = chess.get(square);
  if (!piece || piece.color !== playerColor) return targets;

  const f = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const r = Number(square[1]);
  if (f < 0 || !Number.isFinite(r)) return targets;

  const addIfInBounds = (nf: number, nr: number) => {
    const sq = toSquareName(nf, nr);
    if (sq && sq !== square) targets.add(sq);
  };

  const addRays = (dirs: ReadonlyArray<[number, number]>) => {
    for (const [df, dr] of dirs) {
      for (let step = 1; step <= 7; step += 1) {
        const sq = toSquareName(f + df * step, r + dr * step);
        if (!sq) break;
        targets.add(sq);
      }
    }
  };

  switch (piece.type) {
    case 'p': {
      const dir = playerColor === 'w' ? 1 : -1;
      const startRank = playerColor === 'w' ? 2 : 7;
      addIfInBounds(f, r + dir);
      if (r === startRank) addIfInBounds(f, r + dir * 2);
      // Both diagonal pre-captures are always allowed as premoves
      addIfInBounds(f - 1, r + dir);
      addIfInBounds(f + 1, r + dir);
      break;
    }
    case 'n': {
      const jumps: ReadonlyArray<[number, number]> = [
        [1, 2], [2, 1], [2, -1], [1, -2],
        [-1, -2], [-2, -1], [-2, 1], [-1, 2],
      ];
      for (const [df, dr] of jumps) addIfInBounds(f + df, r + dr);
      break;
    }
    case 'b': {
      addRays([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
      break;
    }
    case 'r': {
      addRays([[1, 0], [-1, 0], [0, 1], [0, -1]]);
      break;
    }
    case 'q': {
      addRays([
        [1, 0], [-1, 0], [0, 1], [0, -1],
        [1, 1], [1, -1], [-1, 1], [-1, -1],
      ]);
      break;
    }
    case 'k': {
      for (let df = -1; df <= 1; df += 1) {
        for (let dr = -1; dr <= 1; dr += 1) {
          if (df === 0 && dr === 0) continue;
          addIfInBounds(f + df, r + dr);
        }
      }
      const castlingRights = fen.split(' ')[2] ?? '';
      if (playerColor === 'w' && square === 'e1') {
        if (castlingRights.includes('K')) {
          targets.add('g1');
          targets.add('h1');
        }
        if (castlingRights.includes('Q')) {
          targets.add('c1');
          targets.add('a1');
        }
      } else if (playerColor === 'b' && square === 'e8') {
        if (castlingRights.includes('k')) {
          targets.add('g8');
          targets.add('h8');
        }
        if (castlingRights.includes('q')) {
          targets.add('c8');
          targets.add('a8');
        }
      }
      break;
    }
  }

  return targets;
}

/**
 * Normalizes a queued King-onto-Rook premove (e.g. e1->h1) into standard UCI
 * castling destination (e1->g1) when the FEN still retains castling rights.
 */
export function normalizePremoveTargetSquare(
  fen: string,
  playerColor: Color,
  from: Square,
  to: Square,
): Square {
  const castlingRights = fen.split(' ')[2] ?? '';
  if (playerColor === 'w' && from === 'e1') {
    if (to === 'h1' && castlingRights.includes('K')) return 'g1';
    if (to === 'a1' && castlingRights.includes('Q')) return 'c1';
  }
  if (playerColor === 'b' && from === 'e8') {
    if (to === 'h8' && castlingRights.includes('k')) return 'g8';
    if (to === 'a8' && castlingRights.includes('q')) return 'c8';
  }
  return to;
}

export function applyUciMove(chess: Chess, uci: string): Move | null {
  const parsed = parseUciMove(uci);
  if (!parsed) return null;
  try {
    return chess.move(parsed);
  } catch {
    return null;
  }
}

export function getMaterialBalanceCp(chess: Chess): number {
  let score = 0;
  const board = chess.board();
  for (const row of board) {
    for (const piece of row) {
      if (!piece || piece.type === 'k') continue;
      const val = PIECE_VALUE_CP[piece.type];
      score += piece.color === 'w' ? val : -val;
    }
  }
  return score;
}

export function findHangingPieces(chess: Chess, color: Color): Square[] {
  const opponent: Color = color === 'w' ? 'b' : 'w';
  const hanging: Square[] = [];
  const board = chess.board();
  for (const row of board) {
    for (const cell of row) {
      if (!cell || cell.color !== color || cell.type === 'k') continue;
      const attacked = chess.isAttacked(cell.square, opponent);
      const defended = chess.isAttacked(cell.square, color);
      if (attacked && !defended) {
        hanging.push(cell.square);
      }
    }
  }
  return hanging;
}

export function getKingSquare(chess: Chess, color: Color): Square | null {
  const board = chess.board();
  for (const row of board) {
    for (const cell of row) {
      if (cell && cell.color === color && cell.type === 'k') {
        return cell.square;
      }
    }
  }
  return null;
}

/**
 * Generates the Level-1 Hint ("Hãy dùng Xe [g7]!") for a puzzle/lesson step,
 * identifying which piece should move without spoiling where it moves to.
 */
export function getStepHintPieceSpeechVi(
  fen: string,
  expectedUci: string | undefined,
  customHintPieceVi?: string,
): { square: Square | null; speechVi: string } {
  const parsed = expectedUci ? parseUciMove(expectedUci) : null;
  if (!parsed) {
    return {
      square: null,
      speechVi: customHintPieceVi ?? 'Hãy quan sát quân chủ lực đang có vị trí thuận lợi nhất!',
    };
  }
  if (customHintPieceVi && customHintPieceVi.trim().length > 0) {
    return { square: parsed.from, speechVi: customHintPieceVi };
  }
  try {
    const chess = new Chess(fen);
    const piece = chess.get(parsed.from);
    if (piece) {
      const pName = PIECE_NAME_VI[piece.type];
      return {
        square: parsed.from,
        speechVi: `Hãy dùng ${pName} [${parsed.from}]!`,
      };
    }
  } catch {
    // Fallback below
  }
  return {
    square: parsed.from,
    speechVi: `Hãy dùng quân ở [${parsed.from}]!`,
  };
}
