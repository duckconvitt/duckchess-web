import { Chess, type Move, type PieceSymbol } from 'chess.js';
import { GM_BOT_PRESETS } from '@/shared/constants';
import type { BotPersonalityId, GmLegendId } from '@/shared/types';
import { moveToUci, PIECE_VALUE_CP } from '../chess/boardUtils';

// Piece-square tables from White's perspective (rank 8 at index 0 -> rank 1 at index 7)
const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 27, 27, 10, 5, 5],
  [0, 0, 0, 24, 24, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -22, -22, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -30, -30, -30, -30, -30, -30, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-30, 5, 15, 20, 20, 15, 5, -30],
  [-30, 0, 15, 20, 20, 15, 0, -30],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -30, -30, -30, -30, -30, -30, -50],
];

const BISHOP_PST = [
  [-25, -25, -25, -15, -15, -25, -25, -25],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 10, 10, 5, 0, -10],
  [-10, 15, 5, 10, 10, 5, 15, -10],
  [-10, 0, 15, 12, 12, 15, 0, -10],
  [-10, 10, 10, 12, 12, 10, 10, -10],
  [-10, 5, 0, 0, 0, 0, 5, -10],
  [-25, -25, -25, -15, -15, -25, -25, -25],
];

const ROOK_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [5, 10, 10, 10, 10, 10, 10, 5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [0, 0, 0, 5, 5, 0, 0, 0],
];

const QUEEN_PST = [
  [-20, -10, -10, -5, -5, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 5, 5, 5, 0, -10],
  [-5, 0, 5, 5, 5, 5, 0, -5],
  [0, 0, 5, 5, 5, 5, 0, -5],
  [-10, 5, 5, 5, 5, 5, 0, -10],
  [-10, 0, 5, 0, 0, 0, 0, -10],
  [-20, -10, -10, -5, -5, -10, -10, -20],
];

const KING_PST = [
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [20, 20, 0, 0, 0, 0, 20, 20],
  [20, 30, 10, 0, 0, 10, 30, 20],
];

const PST_BY_PIECE: Record<PieceSymbol, number[][]> = {
  p: PAWN_PST,
  n: KNIGHT_PST,
  b: BISHOP_PST,
  r: ROOK_PST,
  q: QUEEN_PST,
  k: KING_PST,
};

// Transposition-aware ECO Opening Book (keyed by `board_fen + turn`, covering major openings & gambits)
const ECO_OPENING_LINES: ReadonlyArray<ReadonlyArray<string>> = [
  // Open Games (1. e4 e5) — Italian, Two Knights, Evans, Ruy Lopez, Scotch, Four Knights, Vienna, King's Gambit, Petrov, Philidor, Stafford, Ponziani
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'c2c3', 'g8f6', 'd2d4', 'e5d4', 'c3d4', 'c5b4'],
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3', 'g8f6', 'e1g1', 'd7d6', 'c2c3', 'a7a6'],
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'b2b4', 'c5b4', 'c2c3', 'b4a5', 'd2d4'],
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'd2d3', 'f8c5', 'c2c3', 'd7d6'],
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'f3g5', 'd7d5', 'e4d5', 'b8a5', 'c4b5', 'c7c6'],
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1', 'f8e7', 'f1e1', 'b7b5', 'a4b3', 'd7d6'],
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'g8f6', 'e1g1', 'f6e4', 'd2d4', 'f8e7'],
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'd7d6', 'd2d4', 'c8d7', 'b1c3', 'g8f6'],
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5c6', 'd7c6', 'e1g1'],
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f3d4', 'f8c5', 'c1e3', 'd8f6', 'c2c3'],
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4', 'f3d4', 'g8f6', 'd4c6', 'b7c6', 'e4e5'],
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'b1c3', 'g8f6', 'f1b5', 'f8b4', 'e1g1', 'e8g8'],
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'c2c3', 'g8f6', 'd2d4', 'f6e4'],
  ['e2e4', 'e7e5', 'b1c3', 'g8f6', 'f1c4', 'f6e4', 'd1h5', 'e4d6', 'c4b3'],
  ['e2e4', 'e7e5', 'b1c3', 'g8f6', 'f2f4', 'd7d5', 'f4e5', 'f6e4'],
  ['e2e4', 'e7e5', 'f2f4', 'e5f4', 'g1f3', 'g7g5', 'h2h4'],
  ['e2e4', 'e7e5', 'f2f4', 'f8c5', 'g1f3', 'd7d6'],
  ['e2e4', 'e7e5', 'g1f3', 'g8f6', 'f3e5', 'd7d6', 'e5f3', 'f6e4', 'd2d4', 'd6d5'],
  ['e2e4', 'e7e5', 'g1f3', 'g8f6', 'f3e5', 'b8c6', 'e5c6', 'd7c6'],
  ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'd2d4', 'e5d4', 'f3d4', 'g8f6', 'b1c3'],
  // Sicilian Defense (1. e4 c5 & 1. d4 c5 transpositions — Open, Najdorf, Dragon, Alapin, Smith-Morra, Closed, Grand Prix)
  ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'a7a6', 'c1e3', 'e7e5'],
  ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'g7g6', 'c1e3', 'f8g7', 'f2f3', 'e8g8'],
  ['e2e4', 'c7c5', 'g1f3', 'b8c6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'e7e5'],
  ['e2e4', 'c7c5', 'g1f3', 'b8c6', 'd2d4', 'c5d4', 'f3d4', 'g7g6', 'b1c3', 'f8g7'],
  ['e2e4', 'c7c5', 'g1f3', 'e7e6', 'd2d4', 'c5d4', 'f3d4', 'a7a6', 'b1c3'],
  ['e2e4', 'c7c5', 'c2c3', 'g8f6', 'e4e5', 'f6d5', 'd2d4', 'c5d4'],
  ['e2e4', 'c7c5', 'c2c3', 'd7d5', 'e4d5', 'd8d5', 'd2d4', 'g8f6'],
  ['e2e4', 'c7c5', 'd2d4', 'c5d4', 'c2c3', 'd4c3', 'b1c3', 'b8c6', 'g1f3', 'd7d6', 'f1c4'],
  ['e2e4', 'c7c5', 'd2d4', 'c5d4', 'g1f3', 'b8c6', 'f3d4'],
  ['d2d4', 'c7c5', 'e2e4', 'c5d4', 'g1f3'],
  ['d2d4', 'c7c5', 'd4d5', 'g8f6', 'b1c3', 'e7e6'],
  ['e2e4', 'c7c5', 'b1c3', 'b8c6', 'f2f4', 'g7g6', 'g1f3', 'f8g7'],
  // French, Caro-Kann, Scandinavian, Pirc, Modern, Alekhine
  ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'b1c3', 'g8f6', 'c1g5', 'f8e7'],
  ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'b1c3', 'f8b4', 'e4e5', 'c7c5'],
  ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'e4e5', 'c7c5', 'c2c3', 'b8c6', 'g1f3'],
  ['e2e4', 'e7e6', 'd2d4', 'd7d5', 'e4d5', 'e6d5', 'g1f3', 'g8f6'],
  ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'b1c3', 'd5e4', 'c3e4', 'c8f5', 'e4g3', 'f5g6'],
  ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'e4e5', 'c8f5', 'g1f3', 'e7e6'],
  ['e2e4', 'c7c6', 'd2d4', 'd7d5', 'e4d5', 'c6d5', 'f1d3', 'b8c6', 'c2c3'],
  ['e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5a5', 'd2d4', 'g8f6', 'g1f3'],
  ['e2e4', 'd7d5', 'e4d5', 'g8f6', 'd2d4', 'f6d5', 'g1f3'],
  ['e2e4', 'd7d6', 'd2d4', 'g8f6', 'b1c3', 'g7g6', 'g1f3', 'f8g7'],
  ['e2e4', 'g7g6', 'd2d4', 'f8g7', 'b1c3', 'd7d6'],
  ['e2e4', 'g8f6', 'e4e5', 'f6d5', 'd2d4', 'd7d6', 'g1f3'],
  // Closed & Indian Games (1. d4) — QGD, QGA, Slav, London, Jobava, Catalan, KID, Nimzo, Grünfeld, Dutch
  ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3', 'g8f6', 'c1g5', 'f8e7', 'e2e3', 'e8g8', 'g1f3'],
  ['d2d4', 'd7d5', 'c2c4', 'c7c6', 'g1f3', 'g8f6', 'b1c3', 'd5c4', 'a2a4', 'c8f5'],
  ['d2d4', 'd7d5', 'c2c4', 'd5c4', 'g1f3', 'g8f6', 'e2e3', 'e7e6', 'f1c4', 'c7c5'],
  ['d2d4', 'd7d5', 'c1f4', 'g8f6', 'e2e3', 'e7e6', 'g1f3', 'f8d6', 'f4g3'],
  ['d2d4', 'd7d5', 'c1f4', 'c7c5', 'e2e3', 'b8c6', 'c2c3', 'g8f6'],
  ['d2d4', 'g8f6', 'c1f4', 'g7g6', 'e2e3', 'f8g7', 'g1f3', 'e8g8'],
  ['d2d4', 'g8f6', 'c1f4', 'e7e6', 'e2e3', 'd7d5', 'g1f3', 'c7c5'],
  ['d2d4', 'g8f6', 'b1c3', 'd7d5', 'c1f4', 'c7c6', 'e2e3'],
  ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'b1c3', 'f8b4', 'e2e3', 'e8g8', 'f1d3', 'd7d5'],
  ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'g1f3', 'b7b6', 'g2g3', 'c8b7', 'f1g2'],
  ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'g2g3', 'd7d5', 'f1g2', 'f8e7', 'g1f3', 'e8g8'],
  ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3', 'f8g7', 'e2e4', 'd7d6', 'g1f3', 'e8g8', 'f1e2', 'e7e5'],
  ['d2d4', 'g8f6', 'c2c4', 'g7g6', 'b1c3', 'd7d5', 'c4d5', 'f6d5', 'e2e4', 'd5c3', 'b2c3', 'f8g7'],
  ['d2d4', 'f7f5', 'c2c4', 'g8f6', 'g2g3', 'e7e6', 'f1g2'],
  ['d2d4', 'g8f6', 'c2c4', 'e7e5', 'd4e5', 'f6g4'],
  // Flank Openings (1. c4, 1. Nf3, 1. b3, 1. c3, 1. g3, 1. f4)
  ['c2c4', 'e7e5', 'b1c3', 'g8f6', 'g2g3', 'd7d5', 'c4d5', 'f6d5', 'f1g2'],
  ['c2c4', 'c7c5', 'b1c3', 'b8c6', 'g2g3', 'g7g6', 'f1g2', 'f8g7'],
  ['c2c4', 'g8f6', 'b1c3', 'e7e6', 'g1f3', 'd7d5', 'd2d4'],
  ['g1f3', 'd7d5', 'c2c4', 'e7e6', 'g2g3', 'g8f6', 'f1g2'],
  ['g1f3', 'g8f6', 'g2g3', 'g7g6', 'f1g2', 'f8g7', 'e1g1', 'e8g8'],
  ['b2b3', 'e7e5', 'c1b2', 'b8c6', 'e2e3', 'g8f6'],
];

// Extended ECO Volumes A–E SAN book lines (up to 18 plies) matching Chess.com Master Opening Book
const ECO_SAN_BOOK_LINES: ReadonlyArray<ReadonlyArray<string>> = [
  // Open Games (1.e4 e5) — Petrov, Three/Four Knights, Italian, Scotch Gambit, Ruy Lopez, King's Gambit, Vienna
  ['e4', 'e5', 'Nf3', 'Nf6', 'Nc3', 'Nc6', 'Bb5', 'Bb4', 'O-O', 'O-O', 'd3', 'd6'],
  ['e4', 'e5', 'Nf3', 'Nf6', 'Nc3', 'Bb4'],
  ['e4', 'e5', 'Nf3', 'Nf6', 'd4', 'Nxe4', 'Bd3', 'd5', 'Nxe5'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Nc3', 'Bc5', 'd3', 'd6', 'Bg5', 'h6'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Nc3', 'Bc5', 'O-O', 'd6', 'd3', 'Bg4'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Nc3', 'Nxe4', 'Nxe4', 'd5'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Bc4', 'Bc5', 'c3', 'Nf6', 'cxd4', 'Bb4+'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Bc4', 'Nf6', 'O-O', 'Nxe4'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'O-O', 'c3', 'd5'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'b5', 'Bb3', 'Bc5', 'c3', 'd6'],
  ['e4', 'e5', 'Bc4', 'Nf6', 'd3', 'Bc5', 'Nf3', 'd6', 'O-O', 'O-O'],
  ['e4', 'e5', 'd4', 'exd4', 'c3', 'dxc3', 'Bc4', 'cxb2', 'Bxb2'],
  // Sicilian Defense (1.e4 c5) — Najdorf, Dragon, Closed-to-Dragon, Bc4 Sozin, Alapin, Kan, Taimanov, Rossolimo, Moscow
  ['e4', 'c5', 'Nf3', 'd6', 'Bc4', 'e6', 'O-O', 'Nf6', 'Re1', 'Be7'],
  ['e4', 'c5', 'Nf3', 'd6', 'Bc4', 'Nf6', 'd3', 'Nc6', 'O-O', 'e6'],
  ['e4', 'c5', 'Nf3', 'd6', 'Bb5+', 'Bd7', 'Bxd7+', 'Qxd7', 'c4', 'Nc6', 'Nc3', 'Nf6'],
  ['e4', 'c5', 'Nf3', 'd6', 'Bb5+', 'Nc6', 'O-O', 'Bd7', 'Re1', 'Nf6'],
  ['e4', 'c5', 'Nf3', 'Nc6', 'Bb5', 'g6', 'O-O', 'Bg7', 'Re1', 'Nf6'],
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'f3', 'e5', 'Nb3', 'Be7', 'Be3', 'Be6', 'Qd2', 'O-O'],
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'f3', 'e5', 'Nb3', 'Be7', 'Be3', 'O-O', 'Qd2', 'Be6'],
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5', 'Nb3', 'Be6', 'f3', 'Be7', 'Qd2', 'O-O'],
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5', 'e6', 'f4', 'Be7', 'Qf3', 'Qc7'],
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'O-O-O', 'd5'],
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'Qd2', 'O-O', 'O-O-O', 'Nc6'],
  ['e4', 'c5', 'Nc3', 'd6', 'Nf3', 'Nf6', 'd4', 'cxd4', 'Nxd4', 'g6', 'Be3', 'Bg7', 'Qd2', 'O-O', 'O-O-O'],
  ['e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'd3', 'd6', 'f4', 'e6', 'Nf3', 'Nge7'],
  ['e4', 'c5', 'c3', 'Nc6', 'd4', 'cxd4', 'cxd4', 'd5', 'exd5', 'Qxd5', 'Nf3'],
  ['e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'd4', 'cxd4', 'Nf3', 'Nc6', 'cxd4', 'd6'],
  ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'Nc6', 'Nc3', 'Qc7', 'Be3', 'a6'],
  // Caro-Kann, French, Scandinavian, Owen, Nimzowitsch, Pirc, Modern
  ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nf6', 'Nxf6+', 'exf6', 'c3', 'Bd6'],
  ['e4', 'c6', 'd4', 'd5', 'Nd2', 'dxe4', 'Nxe4', 'Nf6', 'Nxf6+', 'exf6'],
  ['e4', 'c6', 'd4', 'd5', 'Nd2', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'h4', 'h6', 'Nf3', 'Nd7'],
  ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'Bd3', 'Nc6', 'c3', 'Nf6', 'Bf4', 'Bg4', 'Qb3'],
  ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'Bd3', 'Nc6', 'c3', 'Nf6', 'h3', 'e5', 'dxe5', 'Nxe5', 'Nf3'],
  ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'c4', 'Nf6', 'Nc3', 'e6', 'Nf3', 'Be7'],
  ['e4', 'e6', 'd4', 'd5', 'Nd2', 'Nf6', 'e5', 'Nfd7', 'Bd3', 'c5', 'c3', 'Nc6'],
  ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'a3', 'c4'],
  ['e4', 'd5', 'e5', 'Bf5', 'd4', 'e6', 'Nf3', 'c5'],
  ['e4', 'd5', 'e5', 'c5', 'd4', 'Nc6', 'c3', 'Bf5'],
  ['e4', 'd5', 'e5', 'Nc6', 'd4', 'f6'],
  ['e4', 'b6', 'd4', 'Bb7', 'Bd3', 'e6', 'Nf3'],
  ['e4', 'b6', 'Nf3', 'Bb7', 'Nc3', 'e6', 'd4'],
  ['e4', 'Nc6', 'd4', 'd5', 'e5', 'Bf5'],
  ['e4', 'Nc6', 'Nf3', 'e5'],
  // Closed, London, Englund, Queen's Gambit, Slav, Indian, Flank (1.d4, 1.c4, 1.Nf3, 1.c3)
  ['d4', 'e5', 'dxe5', 'Nc6', 'Nf3', 'Qe7'],
  ['d4', 'e5', 'dxe5', 'Bc5', 'Nf3', 'd6', 'exd6', 'Ne7'],
  ['d4', 'd5', 'Bf4', 'Nf6', 'Nf3', 'c5', 'e3', 'Nc6', 'Nbd2', 'e6', 'c3', 'Bd6'],
  ['d4', 'd5', 'Bf4', 'Nf6', 'Nf3', 'c5', 'e3', 'Qb6', 'Nbd2', 'Qxb2', 'dxc5', 'Nc6', 'Rb1', 'Qc3', 'Bb5'],
  ['d4', 'd5', 'Nf3', 'Nc6', 'g3', 'Nf6', 'Bg2', 'Bf5', 'O-O', 'e6'],
  ['d4', 'd5', 'Nf3', 'Nf6', 'c4', 'e6', 'Nc3', 'Be7', 'Bg5', 'O-O', 'e3', 'h6', 'Bh4'],
  ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6', 'e3', 'Nbd7', 'Bd3', 'dxc4', 'Bxc4', 'b5'],
  ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'd5', 'g3', 'Be7', 'Bg2', 'O-O', 'O-O', 'dxc4'],
  ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6'],
  ['d4', 'Nf6', 'Bf4', 'd5', 'e3', 'c5', 'c3', 'Nc6', 'Nd2', 'e6', 'Ngf3', 'Bd6'],
  ['c3', 'Nf6', 'd4', 'd5', 'Bf4', 'e6', 'e3', 'Bd6'],
  ['c3', 'e5', 'd4', 'exd4', 'cxd4', 'd5'],
  ['f4', 'd5', 'Nf3', 'Nf6', 'e3', 'g6', 'Be2', 'Bg7', 'O-O', 'O-O'],
  ['g3', 'd5', 'Bg2', 'Nf6', 'Nf3', 'g6', 'O-O', 'Bg7'],
];

function normalizeFenKey(fen: string): string {
  const parts = fen.split(' ');
  return parts.slice(0, 2).join(' ');
}

const COMPILED_OPENING_BOOK: Map<string, Set<string>> = (() => {
  const map = new Map<string, Set<string>>();
  const recordMove = (key: string, uci: string) => {
    let set = map.get(key);
    if (!set) {
      set = new Set<string>();
      map.set(key, set);
    }
    set.add(uci);
  };

  for (const line of ECO_OPENING_LINES) {
    const board = new Chess();
    for (const uci of line) {
      const key = normalizeFenKey(board.fen());
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      let moved: Move | null = null;
      try {
        moved = board.move({ from, to });
      } catch {
        break;
      }
      if (!moved) break;
      recordMove(key, uci);
    }
  }

  for (const sanLine of ECO_SAN_BOOK_LINES) {
    const board = new Chess();
    for (const san of sanLine) {
      const key = normalizeFenKey(board.fen());
      let moved: Move | null = null;
      try {
        moved = board.move(san);
      } catch {
        break;
      }
      if (!moved) break;
      recordMove(key, moveToUci(moved));
    }
  }
  return map;
})();

export function isBookPosition(fen: string): boolean {
  return COMPILED_OPENING_BOOK.has(normalizeFenKey(fen));
}

export function isBookMove(fen: string, uci: string): boolean {
  const cleanUci = uci.trim().toLowerCase();
  const moves = COMPILED_OPENING_BOOK.get(normalizeFenKey(fen));
  return moves ? moves.has(cleanUci) : false;
}

const COMPILED_GM_OPENING_BOOK: Map<GmLegendId, Map<string, string[]>> = (() => {
  const byGm = new Map<GmLegendId, Map<string, string[]>>();

  for (const gmId of Object.keys(GM_BOT_PRESETS) as GmLegendId[]) {
    const preset = GM_BOT_PRESETS[gmId];
    const posMap = new Map<string, string[]>();
    const addMove = (key: string, uci: string) => {
      const clean = uci.trim().toLowerCase();
      let list = posMap.get(key);
      if (!list) {
        list = [];
        posMap.set(key, list);
      }
      if (!list.includes(clean)) {
        list.push(clean);
      }
    };

    // 1. Compile 1st Black replies against White's opening move
    for (const [whiteFirstUci, blackReplies] of Object.entries(
      preset.preferredBlackRepliesByFirstMove,
    )) {
      const board = new Chess();
      let firstOk = false;
      try {
        firstOk = Boolean(
          board.move({
            from: whiteFirstUci.slice(0, 2),
            to: whiteFirstUci.slice(2, 4),
          }),
        );
      } catch {
        firstOk = false;
      }
      if (!firstOk) continue;

      const key = normalizeFenKey(board.fen());
      for (const replyUci of blackReplies) {
        try {
          const replyMoved = board.move({
            from: replyUci.slice(0, 2),
            to: replyUci.slice(2, 4),
          });
          if (replyMoved) {
            board.undo();
            addMove(key, replyUci);
          }
        } catch {
          // Ignore invalid UCI
        }
      }
    }

    // 2. Compile GM White opening prefixes (up to first 6 plies) + matching Black 2nd/3rd continuations
    for (const line of preset.preferredWhiteOpeningsUci) {
      const board = new Chess();
      const blackReplyMatchesGm =
        line.length >= 2 &&
        Boolean(preset.preferredBlackRepliesByFirstMove[line[0]]?.includes(line[1]));

      for (let ply = 0; ply < Math.min(line.length, 6); ply += 1) {
        const uci = line[ply];
        const key = normalizeFenKey(board.fen());
        let moved: Move | null = null;
        try {
          moved = board.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
          });
        } catch {
          break;
        }
        if (!moved) break;

        if (ply % 2 === 0 || (ply >= 3 && blackReplyMatchesGm)) {
          addMove(key, uci);
        }
      }
    }

    byGm.set(gmId, posMap);
  }

  return byGm;
})();

/**
 * Selects a GM Legend signature opening move when within the first 6 plies (`fullmove <= 3`)
 * of standard chess, matching `preferredWhiteOpeningsUci` or `preferredBlackRepliesByFirstMove`.
 */
export function pickGmSignatureOpeningMove(
  fen: string,
  gmId?: GmLegendId | null,
): EngineCandidate | null {
  if (!gmId || !GM_BOT_PRESETS[gmId]) return null;
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }

  const fullmove = Number(fen.trim().split(/\s+/)[5] ?? '1') || 1;
  const sideToMove = chess.turn();
  const estimatedPlies = (fullmove - 1) * 2 + (sideToMove === 'b' ? 1 : 0);
  if (chess.history().length > 6 || fullmove > 3 || estimatedPlies > 6) {
    return null;
  }

  const preferredUcis = COMPILED_GM_OPENING_BOOK.get(gmId)?.get(normalizeFenKey(fen));
  if (!preferredUcis || preferredUcis.length === 0) return null;

  const legalByUci = new Map<string, Move>();
  for (const m of chess.moves({ verbose: true })) {
    legalByUci.set(moveToUci(m), m);
  }
  const matchedMoves = preferredUcis
    .map((u) => legalByUci.get(u))
    .filter((m): m is Move => Boolean(m));
  if (matchedMoves.length === 0) return null;

  const chosen = matchedMoves[Math.floor(Math.random() * matchedMoves.length)];
  return {
    uci: moveToUci(chosen),
    san: chosen.san,
    scoreWhiteCp: evaluateBoardWhiteCp(chess),
  };
}

const PASSED_PAWN_BONUS_WHITE_ROW = [0, 95, 58, 34, 20, 10, 5, 0];

/**
 * Fast (`~0.002ms`) static board evaluation in centipawns from White's perspective (+ = White better).
 * Avoids invoking `isCheckmate()` / `isDraw()` / `isStalemate()` (which regenerate all legal moves 3x per leaf).
 */
function evaluateBoardStaticWhiteCp(chess: Chess): number {
  let total = 0;
  const board = chess.board();
  let whiteNonPawnCount = 0;
  let blackNonPawnCount = 0;
  let whiteKingPos = { r: 7, c: 4 };
  let blackKingPos = { r: 0, c: 4 };
  const whitePawnRowsByCol: number[][] = [[], [], [], [], [], [], [], []];
  const blackPawnRowsByCol: number[][] = [[], [], [], [], [], [], [], []];

  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const piece = board[r][c];
      if (!piece) continue;
      if (piece.type === 'k') {
        if (piece.color === 'w') whiteKingPos = { r, c };
        else blackKingPos = { r, c };
      } else if (piece.type === 'p') {
        if (piece.color === 'w') whitePawnRowsByCol[c].push(r);
        else blackPawnRowsByCol[c].push(r);
      } else {
        if (piece.color === 'w') whiteNonPawnCount += 1;
        else blackNonPawnCount += 1;
      }
      const base = PIECE_VALUE_CP[piece.type];
      const pstRow = piece.color === 'w' ? r : 7 - r;
      const pstBonus = PST_BY_PIECE[piece.type][pstRow][c];
      const val = base + pstBonus;
      total += piece.color === 'w' ? val : -val;
    }
  }

  // Passed-pawn evaluation
  for (let c = 0; c < 8; c += 1) {
    for (const r of whitePawnRowsByCol[c]) {
      let blocked = false;
      for (let dc = -1; dc <= 1 && !blocked; dc += 1) {
        const nc = c + dc;
        if (nc < 0 || nc > 7) continue;
        for (const br of blackPawnRowsByCol[nc]) {
          if (br < r) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked) total += PASSED_PAWN_BONUS_WHITE_ROW[r];
    }
    for (const r of blackPawnRowsByCol[c]) {
      let blocked = false;
      for (let dc = -1; dc <= 1 && !blocked; dc += 1) {
        const nc = c + dc;
        if (nc < 0 || nc > 7) continue;
        for (const wr of whitePawnRowsByCol[nc]) {
          if (wr > r) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked) total -= PASSED_PAWN_BONUS_WHITE_ROW[7 - r];
    }
  }

  // Endgame corner mop-up heuristic so K+Q / K+R / K+P drive the lone King to the rim
  if (total >= 350 && blackNonPawnCount <= 1) {
    const enemyCenterDist =
      Math.round(Math.abs(blackKingPos.r - 3.5) + Math.abs(blackKingPos.c - 3.5));
    const kingsDist =
      Math.abs(whiteKingPos.r - blackKingPos.r) + Math.abs(whiteKingPos.c - blackKingPos.c);
    total += enemyCenterDist * 14 + (14 - kingsDist) * 7;
  } else if (total <= -350 && whiteNonPawnCount <= 1) {
    const enemyCenterDist =
      Math.round(Math.abs(whiteKingPos.r - 3.5) + Math.abs(whiteKingPos.c - 3.5));
    const kingsDist =
      Math.abs(whiteKingPos.r - blackKingPos.r) + Math.abs(whiteKingPos.c - blackKingPos.c);
    total -= enemyCenterDist * 14 + (14 - kingsDist) * 7;
  }

  return total;
}

/**
 * Static evaluation in centipawns from White's perspective (+ = White better),
 * including terminal checkmate / draw checks for standalone callers.
 */
export function evaluateBoardWhiteCp(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -90000 : 90000;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
    return 0;
  }
  return evaluateBoardStaticWhiteCp(chess);
}

function scoreMoveOrder(move: Move): number {
  let score = 0;
  if (move.captured) {
    score += 10 * PIECE_VALUE_CP[move.captured] - PIECE_VALUE_CP[move.piece];
  }
  if (move.promotion) {
    score += PIECE_VALUE_CP[move.promotion];
  }
  if (move.san.includes('+')) {
    score += 45;
  }
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));
}

interface ParsedSanTacticalMeta {
  san: string;
  toSq: string;
  moverType: PieceSymbol;
  capVal: number;
  promoVal: number;
  orderScore: number;
}

function parseSanMetaFast(chess: Chess, san: string): ParsedSanTacticalMeta {
  let core = san;
  let checkBonus = 0;
  if (core.endsWith('#')) {
    checkBonus = 20000;
    core = core.slice(0, -1);
  } else if (core.endsWith('+')) {
    checkBonus = 45;
    core = core.slice(0, -1);
  }
  if (core === 'O-O' || core === 'O-O-O') {
    return {
      san,
      toSq: '',
      moverType: 'k',
      capVal: 0,
      promoVal: 0,
      orderScore: 30 + checkBonus,
    };
  }
  let promoVal = 0;
  const eqIdx = core.indexOf('=');
  if (eqIdx !== -1) {
    const pCh = core[eqIdx + 1]?.toLowerCase() as PieceSymbol | undefined;
    promoVal = (pCh && PIECE_VALUE_CP[pCh]) || 900;
    core = core.slice(0, eqIdx);
  }
  const toSq = core.slice(-2);
  const firstCh = core[0];
  const moverType: PieceSymbol =
    firstCh >= 'A' && firstCh <= 'Z' ? (firstCh.toLowerCase() as PieceSymbol) : 'p';
  let capVal = 0;
  if (core.includes('x')) {
    const targetPiece = chess.get(toSq as Parameters<Chess['get']>[0]);
    capVal = targetPiece ? PIECE_VALUE_CP[targetPiece.type] : PIECE_VALUE_CP.p;
  }
  const orderScore =
    (capVal > 0 ? 10 * capVal - PIECE_VALUE_CP[moverType] : 0) + promoVal + checkBonus;
  return { san, toSq, moverType, capVal, promoVal, orderScore };
}

function orderSanMovesFast(chess: Chess, sans: string[]): ParsedSanTacticalMeta[] {
  const list = new Array<ParsedSanTacticalMeta>(sans.length);
  for (let i = 0; i < sans.length; i += 1) {
    list[i] = parseSanMetaFast(chess, sans[i]);
  }
  list.sort((a, b) => b.orderScore - a.orderScore);
  return list;
}

function quiescence(
  chess: Chess,
  alpha: number,
  beta: number,
  maximizing: boolean,
  depthLeft: number,
  focusSq?: string,
  deadlineMs?: number,
): number {
  const standPat = evaluateBoardStaticWhiteCp(chess);
  if (depthLeft <= 0 || (deadlineMs !== undefined && performance.now() >= deadlineMs)) {
    return standPat;
  }

  if (maximizing) {
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;

    const sans = chess.moves();
    if (sans.length === 0) {
      return chess.inCheck() ? -90000 : 0;
    }

    const tacticalMetas: ParsedSanTacticalMeta[] = [];
    for (let i = 0; i < sans.length; i += 1) {
      const s = sans[i];
      if (!s.includes('x') && !s.includes('=')) continue;
      const meta = parseSanMetaFast(chess, s);
      if (depthLeft <= 2 && focusSq && meta.toSq !== focusSq && meta.promoVal === 0) {
        continue;
      }
      const swing = meta.capVal + meta.promoVal + 180;
      if (standPat + swing < alpha) continue;
      tacticalMetas.push(meta);
    }
    tacticalMetas.sort((a, b) => b.orderScore - a.orderScore);

    for (let i = 0; i < tacticalMetas.length; i += 1) {
      const meta = tacticalMetas[i];
      if (meta.san.endsWith('#')) return 90000;
      chess.move(meta.san);
      if (
        meta.promoVal === 0 &&
        meta.toSq !== focusSq &&
        meta.capVal + 60 < PIECE_VALUE_CP[meta.moverType] &&
        chess.isAttacked(meta.toSq as Parameters<Chess['isAttacked']>[0], chess.turn())
      ) {
        chess.undo();
        continue;
      }
      const score = quiescence(chess, alpha, beta, false, depthLeft - 1, meta.toSq, deadlineMs);
      chess.undo();
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  if (standPat <= alpha) return alpha;
  if (standPat < beta) beta = standPat;

  const sans = chess.moves();
  if (sans.length === 0) {
    return chess.inCheck() ? 90000 : 0;
  }

  const tacticalMetas: ParsedSanTacticalMeta[] = [];
  for (let i = 0; i < sans.length; i += 1) {
    const s = sans[i];
    if (!s.includes('x') && !s.includes('=')) continue;
    const meta = parseSanMetaFast(chess, s);
    if (depthLeft <= 2 && focusSq && meta.toSq !== focusSq && meta.promoVal === 0) {
      continue;
    }
    const swing = meta.capVal + meta.promoVal + 180;
    if (standPat - swing > beta) continue;
    tacticalMetas.push(meta);
  }
  tacticalMetas.sort((a, b) => b.orderScore - a.orderScore);

  for (let i = 0; i < tacticalMetas.length; i += 1) {
    const meta = tacticalMetas[i];
    if (meta.san.endsWith('#')) return -90000;
    chess.move(meta.san);
    if (
      meta.promoVal === 0 &&
      meta.toSq !== focusSq &&
      meta.capVal + 60 < PIECE_VALUE_CP[meta.moverType] &&
      chess.isAttacked(meta.toSq as Parameters<Chess['isAttacked']>[0], chess.turn())
    ) {
      chess.undo();
      continue;
    }
    const score = quiescence(chess, alpha, beta, true, depthLeft - 1, meta.toSq, deadlineMs);
    chess.undo();
    if (score <= alpha) return alpha;
    if (score < beta) beta = score;
  }
  return beta;
}

function alphabeta(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  deadlineMs?: number,
): number {
  if (chess.isInsufficientMaterial() || chess.isThreefoldRepetition()) {
    return 0;
  }
  if (depth <= 0 || (deadlineMs !== undefined && performance.now() >= deadlineMs)) {
    return quiescence(chess, alpha, beta, maximizing, 3, undefined, deadlineMs);
  }

  const sans = chess.moves();
  if (sans.length === 0) {
    return chess.inCheck() ? (maximizing ? -90000 - depth * 50 : 90000 + depth * 50) : 0;
  }

  const ordered = orderSanMovesFast(chess, sans);
  if (maximizing) {
    let best = -Infinity;
    for (let i = 0; i < ordered.length; i += 1) {
      if (deadlineMs !== undefined && performance.now() >= deadlineMs) break;
      const meta = ordered[i];
      if (meta.san.endsWith('#')) return 90000 + depth * 50;
      chess.move(meta.san);
      const val = alphabeta(chess, depth - 1, alpha, beta, false, deadlineMs);
      chess.undo();
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  }

  let best = Infinity;
  for (let i = 0; i < ordered.length; i += 1) {
    if (deadlineMs !== undefined && performance.now() >= deadlineMs) break;
    const meta = ordered[i];
    if (meta.san.endsWith('#')) return -90000 - depth * 50;
    chess.move(meta.san);
    const val = alphabeta(chess, depth - 1, alpha, beta, true, deadlineMs);
    chess.undo();
    if (val < best) best = val;
    if (val < beta) beta = val;
    if (beta <= alpha) break;
  }
  return best;
}

export interface EngineCandidate {
  uci: string;
  san: string;
  scoreWhiteCp: number;
}

export function rankMoves(fen: string, depth = 2, maxThinkMs?: number): EngineCandidate[] {
  const chess = new Chess(fen);
  const sideToMove = chess.turn();
  const orderedSans = orderSanMovesFast(chess, chess.moves());
  if (orderedSans.length === 0) return [];

  const maximizingAfter = sideToMove === 'b'; // after white moves, black minimizes; after black moves, white maximizes
  const deadlineMs =
    maxThinkMs !== undefined && maxThinkMs > 0 ? performance.now() + maxThinkMs : undefined;
  const ROOT_MARGIN_CP = 190;

  // Pass 1: Always complete a fast (~12ms) 2-ply + quiescence pass across all root moves
  const baseDepth = Math.min(2, Math.max(1, depth));
  let bestWhiteSoFar = sideToMove === 'w' ? -Infinity : Infinity;
  const candidates: EngineCandidate[] = [];

  for (let i = 0; i < orderedSans.length; i += 1) {
    const meta = orderedSans[i];
    const moved = chess.move(meta.san);
    const uci = moveToUci(moved);
    let scoreWhiteCp: number;
    if (meta.san.endsWith('#')) {
      scoreWhiteCp = sideToMove === 'w' ? 90000 + baseDepth * 50 : -90000 - baseDepth * 50;
    } else {
      const rootAlpha =
        sideToMove === 'w' && Number.isFinite(bestWhiteSoFar)
          ? bestWhiteSoFar - ROOT_MARGIN_CP
          : -Infinity;
      const rootBeta =
        sideToMove === 'b' && Number.isFinite(bestWhiteSoFar)
          ? bestWhiteSoFar + ROOT_MARGIN_CP
          : Infinity;
      scoreWhiteCp = alphabeta(
        chess,
        Math.max(0, baseDepth - 1),
        rootAlpha,
        rootBeta,
        maximizingAfter,
        i >= 5 ? deadlineMs : undefined,
      );
    }
    chess.undo();

    if (sideToMove === 'w' && scoreWhiteCp > bestWhiteSoFar) {
      bestWhiteSoFar = scoreWhiteCp;
    } else if (sideToMove === 'b' && scoreWhiteCp < bestWhiteSoFar) {
      bestWhiteSoFar = scoreWhiteCp;
    }

    candidates.push({ uci, san: meta.san, scoreWhiteCp });
  }

  candidates.sort((a, b) =>
    sideToMove === 'w' ? b.scoreWhiteCp - a.scoreWhiteCp : a.scoreWhiteCp - b.scoreWhiteCp,
  );

  // Pass 2: Iterative deepening to `depth >= 3` strictly bounded by `deadlineMs`
  if (depth >= 3) {
    let deepBestWhite = sideToMove === 'w' ? -Infinity : Infinity;
    for (let i = 0; i < candidates.length; i += 1) {
      if (deadlineMs !== undefined && performance.now() >= deadlineMs) {
        break;
      }
      const cand = candidates[i];
      if (cand.san.endsWith('#')) {
        cand.scoreWhiteCp = sideToMove === 'w' ? 90000 + depth * 50 : -90000 - depth * 50;
      } else {
        const rootAlpha =
          sideToMove === 'w' && Number.isFinite(deepBestWhite)
            ? deepBestWhite - ROOT_MARGIN_CP
            : -Infinity;
        const rootBeta =
          sideToMove === 'b' && Number.isFinite(deepBestWhite)
            ? deepBestWhite + ROOT_MARGIN_CP
            : Infinity;
        chess.move(cand.san);
        const deepScore = alphabeta(
          chess,
          depth - 1,
          rootAlpha,
          rootBeta,
          maximizingAfter,
          deadlineMs,
        );
        chess.undo();
        if (deadlineMs === undefined || performance.now() < deadlineMs) {
          cand.scoreWhiteCp = deepScore;
        } else {
          break;
        }
      }
      if (sideToMove === 'w' && cand.scoreWhiteCp > deepBestWhite) {
        deepBestWhite = cand.scoreWhiteCp;
      } else if (sideToMove === 'b' && cand.scoreWhiteCp < deepBestWhite) {
        deepBestWhite = cand.scoreWhiteCp;
      }
    }

    candidates.sort((a, b) =>
      sideToMove === 'w' ? b.scoreWhiteCp - a.scoreWhiteCp : a.scoreWhiteCp - b.scoreWhiteCp,
    );
  }

  return candidates;
}

/**
 * Evaluates a single already-applied move at exact 2-ply depth (1 opponent reply + quiescence)
 * so blunders pruned by `rankMoves`'s root margin still report exact cpLoss (<5ms).
 */
export function evaluateAfterMove2PlyExact(chessAfterMove: Chess): number {
  return alphabeta(
    chessAfterMove,
    1,
    -Infinity,
    Infinity,
    chessAfterMove.turn() === 'w',
  );
}

const BALANCED_EVAL_CACHE_MAX = 400;
const balancedEvalCache = new Map<string, number>();

export function evaluatePositionCp(fen: string, depth = 2): number {
  const chess = new Chess(fen);
  return alphabeta(chess, depth, -Infinity, Infinity, chess.turn() === 'w');
}

function tacticalAlphabeta(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  allowForcedCheckMateProbe: boolean,
   tacticalRepliesOnly = false,
): number {
  if (chess.isGameOver()) {
    return evaluateBoardWhiteCp(chess);
  }
  if (depth <= 0) {
    // Fast (<3ms) 2-ply forced-evasion + tactical-reply probe when King is in check with <= 2 legal evasions
    // (solves 5-ply forcing sacrifices like 5.Nxe5!! Bxd1 6.Bxf7+ Ke7 7.Nd5# without tree explosion).
    if (allowForcedCheckMateProbe && chess.inCheck()) {
      const evasions = orderMoves(chess.moves({ verbose: true }));
      if (evasions.length <= 2) {
        if (maximizing) {
          let best = -Infinity;
          for (const ev of evasions) {
            chess.move(ev);
            const val = tacticalAlphabeta(chess, 1, alpha, beta, false, false, true);
            chess.undo();
            if (val > best) best = val;
            if (val > alpha) alpha = val;
            if (beta <= alpha) break;
          }
          return best;
        }
        let best = Infinity;
        for (const ev of evasions) {
          chess.move(ev);
          const val = tacticalAlphabeta(chess, 1, alpha, beta, true, false, true);
          chess.undo();
          if (val < best) best = val;
          if (val < beta) beta = val;
          if (beta <= alpha) break;
        }
        return best;
      }
    }
    return quiescence(chess, alpha, beta, maximizing, 3);
  }

  const allMoves = chess.moves({ verbose: true });
  // At depth === 1 (player's tactical follow-up after opponent's recapture/defense),
  // focus on forcing moves (checks, captures, promotions) so 3-ply sacrifice verification runs in <40ms!
  const useForcingOnly = tacticalRepliesOnly || depth === 1;
  const filtered = useForcingOnly
    ? allMoves.filter(
        (m) =>
          Boolean(m.captured) ||
          Boolean(m.promotion) ||
          m.san.includes('+') ||
          m.san.includes('#'),
      )
    : allMoves;

  if (useForcingOnly && filtered.length === 0) {
    return quiescence(chess, alpha, beta, maximizing, 2);
  }

  const moves = orderMoves(filtered);

  if (maximizing) {
    let best = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = tacticalAlphabeta(
        chess,
        depth - 1,
        alpha,
        beta,
        false,
        allowForcedCheckMateProbe,
        false,
      );
      chess.undo();
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  }

  let best = Infinity;
  for (const move of moves) {
    chess.move(move);
    const val = tacticalAlphabeta(
      chess,
      depth - 1,
      alpha,
      beta,
      true,
      allowForcedCheckMateProbe,
      false,
    );
    chess.undo();
    if (val < best) best = val;
    if (val < beta) beta = val;
    if (beta <= alpha) break;
  }
  return best;
}

/**
 * Targeted 3-ply + forced-check-evasion verification used when checking
 * whether a piece sacrifice by `sacrificingSide` is genuinely Brilliant (!!).
 * Always uses a full [-Infinity, +Infinity] window because fail-hard quiescence
 * would otherwise clamp refuted blunders up to the lower alpha/beta bound!
 */
export function evaluateAfterMove3Ply(
  chessAfterMove: Chess,
  floorPovCp?: number,
): number {
  const opponentMaximizing = chessAfterMove.turn() === 'w';
  const alpha =
    floorPovCp !== undefined && !opponentMaximizing ? floorPovCp : -Infinity;
  const beta =
    floorPovCp !== undefined && opponentMaximizing ? -floorPovCp : Infinity;
  return tacticalAlphabeta(
    chessAfterMove,
    2,
    alpha,
    beta,
    opponentMaximizing,
    true,
    false,
  );
}

/**
 * Fast (<5ms), zero-oscillation evaluation for the live EvalBar.
 * Averages 0-quiet-ply quiescence (v0) and 1-quiet-ply alphabeta (v1) so the
 * side-to-move's 1-move PST tempo bonus cancels out cleanly across accurate moves
 * instead of oscillating down on the player's turn and up on the opponent's turn.
 */
export function evaluatePositionBalancedCp(fen: string): number {
  const cacheKey = normalizeFenKey(fen);
  const cached = balancedEvalCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const chess = new Chess(fen);
  let score: number;
  if (chess.isGameOver()) {
    score = evaluateBoardWhiteCp(chess);
  } else {
    const maximizing = chess.turn() === 'w';
    const deadlineMs = performance.now() + 35;
    const v0 = quiescence(chess, -Infinity, Infinity, maximizing, 2, undefined, deadlineMs);
    const v1 = alphabeta(chess, 1, -Infinity, Infinity, maximizing, deadlineMs);
    if (Math.abs(v1) >= 50000) {
      score = v1;
    } else if (Math.abs(v0) >= 50000) {
      score = v0;
    } else {
      score = Math.round((v0 + v1) / 2);
    }
  }

  if (balancedEvalCache.size >= BALANCED_EVAL_CACHE_MAX) {
    const oldest = balancedEvalCache.keys().next().value;
    if (oldest !== undefined) balancedEvalCache.delete(oldest);
  }
  balancedEvalCache.set(cacheKey, score);
  return score;
}

function computePersonalityStyleBonusCp(
  move: Move,
  side: 'w' | 'b',
  personality: BotPersonalityId,
): number {
  if (personality === 'coach') return 0;

  const toRank = Number(move.to[1]) || 4;
  const forwardAdvance = side === 'w' ? toRank - 4 : 5 - toRank;

  if (personality === 'aggressive') {
    let bonus = 0;
    if (move.san.includes('+') || move.san.includes('#')) bonus += 42;
    if (move.captured) bonus += 28;
    if (forwardAdvance >= 1) bonus += forwardAdvance * 11;
    if (move.piece === 'q' || move.piece === 'r') bonus += 10;
    return bonus;
  }

  if (personality === 'solid') {
    let bonus = 0;
    if (move.flags.includes('k') || move.flags.includes('q')) bonus += 48;
    if (
      move.piece === 'p' &&
      ['c3', 'd3', 'e3', 'c6', 'd6', 'e6', 'g3', 'g6'].includes(move.to)
    ) {
      bonus += 22;
    }
    if (move.captured && PIECE_VALUE_CP[move.captured] >= PIECE_VALUE_CP[move.piece]) {
      bonus += 20;
    }
    if (move.piece === 'q' && forwardAdvance >= 2) bonus -= 18;
    return bonus;
  }

  if (personality === 'tricky') {
    let bonus = 0;
    if (move.piece === 'n') bonus += 34;
    if (move.piece === 'b') bonus += 20;
    if (move.san.includes('+')) bonus += 24;
    if (['c4', 'b5', 'g4', 'g5', 'e4', 'd4', 'e5', 'd5', 'f4', 'f5'].includes(move.to)) {
      bonus += 16;
    }
    return bonus;
  }

  return 0;
}

export function chooseBotMove(
  fen: string,
  targetElo: number,
  personality: BotPersonalityId = 'coach',
  gmId?: GmLegendId | null,
): EngineCandidate | null {
  if (gmId) {
    const gmMove = pickGmSignatureOpeningMove(fen, gmId);
    if (gmMove) return gmMove;
  }

  const chess = new Chess(fen);
  const sideToMove = chess.turn();
  const bookSet = COMPILED_OPENING_BOOK.get(normalizeFenKey(fen));
  if (bookSet && bookSet.size > 0 && targetElo >= 700) {
    const legal = chess.moves({ verbose: true });
    const bookMoves = legal.filter((m) => bookSet.has(moveToUci(m)));
    if (bookMoves.length > 0) {
      bookMoves.sort(
        (a, b) =>
          computePersonalityStyleBonusCp(b, sideToMove, personality) -
          computePersonalityStyleBonusCp(a, sideToMove, personality),
      );
      const topPool =
        personality === 'coach'
          ? bookMoves
          : bookMoves.slice(0, Math.max(1, Math.min(2, bookMoves.length)));
      const matched = topPool[Math.floor(Math.random() * topPool.length)];
      return {
        uci: moveToUci(matched),
        san: matched.san,
        scoreWhiteCp: evaluateBoardWhiteCp(chess),
      };
    }
  }

  const depth = targetElo >= 1300 ? 3 : 2;
  const ranked = rankMoves(fen, depth, depth >= 3 ? 85 : 105);
  if (ranked.length === 0) return null;

  if (personality !== 'coach' && ranked.length > 1) {
    const bestScoreWhite = ranked[0].scoreWhiteCp;
    const maxDropCp = targetElo >= 1300 ? 48 : targetElo >= 900 ? 75 : 120;
    const viable = ranked.filter((cand) => {
      const drop =
        sideToMove === 'w'
          ? bestScoreWhite - cand.scoreWhiteCp
          : cand.scoreWhiteCp - bestScoreWhite;
      return drop <= maxDropCp;
    });
    if (viable.length > 1) {
      const viableMoves = new Map<string, Move>();
      for (const v of viable) {
        const mv = chess.move(v.san);
        viableMoves.set(v.uci, mv);
        chess.undo();
      }
      viable.sort((a, b) => {
        const ma = viableMoves.get(a.uci);
        const mb = viableMoves.get(b.uci);
        const adjA =
          (sideToMove === 'w' ? a.scoreWhiteCp : -a.scoreWhiteCp) +
          (ma ? computePersonalityStyleBonusCp(ma, sideToMove, personality) : 0);
        const adjB =
          (sideToMove === 'w' ? b.scoreWhiteCp : -b.scoreWhiteCp) +
          (mb ? computePersonalityStyleBonusCp(mb, sideToMove, personality) : 0);
        return adjB - adjA;
      });
      if (targetElo >= 1150) {
        return viable[0];
      }
      const pool = viable.slice(0, Math.min(viable.length, targetElo <= 600 ? 4 : 2));
      return pool[Math.floor(Math.random() * pool.length)];
    }
  }

  // Scale natural human inaccuracy by Elo
  if (targetElo <= 500) {
    const pool = ranked.slice(0, Math.min(ranked.length, 6));
    return pool[Math.floor(Math.random() * pool.length)];
  }
  if (targetElo <= 800) {
    const pool = ranked.slice(0, Math.min(ranked.length, 3));
    return Math.random() < 0.55 ? ranked[0] : pool[Math.floor(Math.random() * pool.length)];
  }
  if (targetElo <= 1150) {
    const pool = ranked.slice(0, Math.min(ranked.length, 2));
    return Math.random() < 0.78 ? ranked[0] : pool[pool.length - 1];
  }
  return ranked[0];
}
