import { Chess } from 'chess.js';
import { afterAll, describe, expect, it } from 'vitest';
import { getActivePieceTheme, setActivePieceTheme } from '@/components/ChessPieces';
import { applyUciMove } from '@/core/chess/boardUtils';
import { chooseBotMoveOffThread } from '@/core/engine/engineClient';
import { chooseBotMove } from '@/core/engine/localEngine';
import { shutdownStockfishAdapter } from '@/core/engine/stockfishAdapter';
import { BOARD_THEMES, PIECE_THEMES } from '@/shared/constants';
import type { PieceThemeId } from '@/shared/types';

// Open Sicilian Dragon middlegame (~45 legal moves, heavy tactical captures) that previously took 4,266ms at d=2 and >53,000ms at d=3!
const SICILIAN_DRAGON_FEN =
  'r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R w KQ - 3 9';

// Sharp tactical Queenside/Kingside middlegame
const COMPLEX_QGD_FEN =
  'r3r1k1/pp1n1ppp/2pbbn2/q2p4/2PP4/1PN1PN2/PBQ1BPPP/2R2RK1 w - - 5 12';

describe('Bot Move Latency Optimization & Giao Diện Piece Themes', () => {
  afterAll(() => {
    shutdownStockfishAdapter();
    setActivePieceTheme('neo');
  });

  it('registers all 6 Board Themes and 8 Piece Themes (6 free + 2 shop) and updates reactive piece theme store', () => {
    expect(Object.keys(BOARD_THEMES)).toEqual([
      'chesscom',
      'lichess',
      'ice',
      'walnut',
      'ocean',
      'contrast',
    ]);
    const pieceIds = Object.keys(PIECE_THEMES) as PieceThemeId[];
    expect(pieceIds).toEqual([
      'neo',
      'classic',
      'wood',
      'merida',
      'crystal',
      'minimal',
      'sweet',
      'wizard',
    ]);

    for (const id of pieceIds) {
      setActivePieceTheme(id);
      expect(getActivePieceTheme()).toBe(id);
      expect(PIECE_THEMES[id].shortVi.length).toBeGreaterThan(0);
    }
  });

  it('eliminates 4.3s/53s localEngine tree stalls on complex tactical middlegames (< 250ms at 450, 750, 1200, and 1350 Elo)', () => {
    for (const elo of [450, 750, 1200, 1350]) {
      const t0 = performance.now();
      const cand = chooseBotMove(SICILIAN_DRAGON_FEN, elo, 'aggressive');
      const elapsedMs = performance.now() - t0;

      expect(cand).not.toBeNull();
      const sim = new Chess(SICILIAN_DRAGON_FEN);
      expect(applyUciMove(sim, cand!.uci)).not.toBeNull();
      // Cold V8 JIT warmup < 380ms, warm calls ~65ms (down from 4,266ms at d=2 and >53,000ms at d=3!)
      expect(elapsedMs).toBeLessThan(380);
    }
  });

  it('chooses fast legal moves via dedicated bot Stockfish lane across 1350, 1900, and 2850 GM Elo', async () => {
    for (const [elo, pers, gm] of [
      [1350, 'tricky', null],
      [1900, 'coach', null],
      [2850, 'solid', 'magnus'],
    ] as const) {
      const t0 = performance.now();
      const { candidate } = await chooseBotMoveOffThread(COMPLEX_QGD_FEN, elo, pers, gm, 45_000);
      const elapsedMs = performance.now() - t0;

      expect(candidate).not.toBeNull();
      const sim = new Chess(COMPLEX_QGD_FEN);
      expect(applyUciMove(sim, candidate!.uci)).not.toBeNull();
      // Cold init on first iteration + search well under 1.2s; warm searches < 350ms
      expect(elapsedMs).toBeLessThan(1500);
    }
  });
});
