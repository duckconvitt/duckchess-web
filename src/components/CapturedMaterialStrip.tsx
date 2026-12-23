import React, { useMemo } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';

interface CapturedMaterialStripProps {
  fen: string;
  /** The side whose player bar this strip sits on ('w' shows Black pieces captured by White + White's net advantage) */
  side: 'w' | 'b';
  className?: string;
}

const STARTING_COUNTS: Record<Exclude<PieceSymbol, 'k'>, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

const PIECE_POINTS: Record<Exclude<PieceSymbol, 'k'>, number> = {
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
};

const PIECE_GLYPHS: Record<'w' | 'b', Record<Exclude<PieceSymbol, 'k'>, string>> = {
  w: { q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

const DISPLAY_ORDER: Array<Exclude<PieceSymbol, 'k'>> = ['q', 'r', 'b', 'n', 'p'];

export function computeMaterialSnapshot(fen: string): {
  capturedByWhite: Array<Exclude<PieceSymbol, 'k'>>;
  capturedByBlack: Array<Exclude<PieceSymbol, 'k'>>;
  whiteAdvPoints: number;
} {
  const counts: Record<'w' | 'b', Record<Exclude<PieceSymbol, 'k'>, number>> = {
    w: { q: 0, r: 0, b: 0, n: 0, p: 0 },
    b: { q: 0, r: 0, b: 0, n: 0, p: 0 },
  };

  try {
    const chess = new Chess(fen);
    const board = chess.board();
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const sq = board[r][c];
        if (!sq || sq.type === 'k') continue;
        counts[sq.color][sq.type] += 1;
      }
    }
  } catch {
    return { capturedByWhite: [], capturedByBlack: [], whiteAdvPoints: 0 };
  }

  const capturedByWhite: Array<Exclude<PieceSymbol, 'k'>> = [];
  const capturedByBlack: Array<Exclude<PieceSymbol, 'k'>> = [];
  let whitePts = 0;
  let blackPts = 0;

  for (const p of DISPLAY_ORDER) {
    whitePts += counts.w[p] * PIECE_POINTS[p];
    blackPts += counts.b[p] * PIECE_POINTS[p];

    const missingBlack = Math.max(0, STARTING_COUNTS[p] - counts.b[p]);
    for (let i = 0; i < missingBlack; i += 1) capturedByWhite.push(p);

    const missingWhite = Math.max(0, STARTING_COUNTS[p] - counts.w[p]);
    for (let i = 0; i < missingWhite; i += 1) capturedByBlack.push(p);
  }

  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvPoints: whitePts - blackPts,
  };
}

export const CapturedMaterialStrip: React.FC<CapturedMaterialStripProps> = ({
  fen,
  side,
  className = '',
}) => {
  const { captured, netAdv } = useMemo(() => {
    const snap = computeMaterialSnapshot(fen);
    if (side === 'w') {
      return {
        captured: snap.capturedByWhite,
        netAdv: Math.max(0, snap.whiteAdvPoints),
      };
    }
    return {
      captured: snap.capturedByBlack,
      netAdv: Math.max(0, -snap.whiteAdvPoints),
    };
  }, [fen, side]);

  if (captured.length === 0 && netAdv === 0) return null;

  // Group identical pieces tightly so multiple pawns don't overflow small screens
  const enemyColor: 'w' | 'b' = side === 'w' ? 'b' : 'w';

  return (
    <div
      className={`inline-flex items-center gap-1 text-[12px] leading-none select-none ${className}`}
      aria-label="Chênh lệch quân cờ"
    >
      {captured.length > 0 && (
        <span className="inline-flex items-center tracking-[-0.12em] text-[#B8B6B2]">
          {captured.slice(0, 12).map((p, idx) => (
            <span key={`${p}-${idx}`}>{PIECE_GLYPHS[enemyColor][p]}</span>
          ))}
        </span>
      )}
      {netAdv > 0 && (
        <span className="ml-0.5 rounded bg-[#34322F] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#D8D6D2]">
          +{netAdv}
        </span>
      )}
    </div>
  );
};
