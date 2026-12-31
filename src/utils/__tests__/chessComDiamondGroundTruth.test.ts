import { describe, expect, it } from 'vitest';
import { analyzeFullGamePgnWithStockfish } from '@/core/chesscom/chessComService';
import {
  classifyChessComMoveV2,
  computeGameAccuracy,
  computeMoveAccuracy,
  estimateGamePerformanceElo,
} from '@/core/engine/seeAndWinProb';
import { MOVE_QUALITY_META } from '@/shared/constants';

describe('Chess.com Diamond Ground-Truth Calibration Suite (11-Category Taxonomy, CAPS2 & 3550 Game Rating)', () => {
  it('exposes full 11-category Chess.com move taxonomy including Excellent (Xuất sắc)', () => {
    expect(MOVE_QUALITY_META.excellent).toBeDefined();
    expect(MOVE_QUALITY_META.excellent.colorHex).toBe('#96BC4B');
    expect(MOVE_QUALITY_META.excellent.labelVi).toBe('Xuất sắc');
  });

  it('calibrates CAPS2 damped-CPL move accuracy and 100..3550 outcome-aware Game Rating against Chess.com Diamond benchmarks', () => {
    // Super-GM winning performance (e.g. GM Nihal Sarin 3323 vs 3210, 97.7% Acc, 0-1 -> 3550)
    const superGmRating = estimateGamePerformanceElo(97.7, 3323, 3210, 1);
    expect(superGmRating).toBeGreaterThanOrEqual(3350);
    expect(superGmRating).toBeLessThanOrEqual(3550);

    // Super-GM Tunartank (2981) vs GM LPSupi (3082): 95.7% win -> ~3350; 79.9% loss -> ~2650
    const supiRating = estimateGamePerformanceElo(95.7, 3082, 2981, 1);
    const tunarRating = estimateGamePerformanceElo(79.9, 2981, 3082, 0);
    expect(supiRating).toBeGreaterThanOrEqual(3150);
    expect(tunarRating).toBeGreaterThanOrEqual(2450);
    expect(tunarRating).toBeLessThan(supiRating);

    // Beginner loss vs win separation (e.g. 470 vs 506, 78% loss -> ~450-650; 95.7% win -> ~1150-1350)
    const beginnerLoss = estimateGamePerformanceElo(78.0, 470, 506, 0);
    const beginnerWin = estimateGamePerformanceElo(95.7, 506, 470, 1);
    expect(beginnerLoss).toBeLessThanOrEqual(700);
    expect(beginnerWin).toBeGreaterThanOrEqual(1050);

    // Damped CPL ensures lopsided -600cp mistakes still lose CAPS2 precision rather than scoring 98%
    const tailMistakeAcc = computeMoveAccuracy(5.0, 3.5, false, 180, 600);
    expect(tailMistakeAcc).toBeLessThan(90);

    const gameAcc = computeGameAccuracy(
      [50, 50, 48, 49, 30],
      [
        { plyIdx: 0, acc: 100, isBook: true },
        { plyIdx: 2, acc: 96, isBook: false },
        { plyIdx: 4, acc: 44, isBook: false },
      ],
    );
    expect(gameAcc).toBeGreaterThan(60);
    expect(gameAcc).toBeLessThan(80);
  });

  it('classifies missed short forced mates (M1..M3), newly-allowed short mates, and Excellent band accurately', () => {
    const baseInput = {
      inBook: false,
      isCheckmate: false,
      playedUci: 'd4d3',
      bestUci: 'd4d1',
      cpLoss: 450,
      beforeWinPctPov: 99.8,
      bestWinPctPov: 99.8,
      playedWinPctPov: 98.2,
      secondBestWinPctPov: 98.2,
      secondBestMateInPov: null,
      bestMateInPov: 2,
      legalMoveCount: 24,
      sacrifice: null,
      playedMateInPov: null,
      preMaterialLeadPovCp: 900,
      hadNonSacMateIn1: false,
      isRoutineRecapture: false,
      isUndefendedFreeCapture: false,
      isUnderpromotion: false,
      hasFailingAlternativeCapture: false,
      moverElo: 700,
      oppSharpness: 0,
      oppMateIn: null,
      trickySignals: null,
    };

    // Missing M2 while still +10 pawns up is Miss (✖) on Chess.com, not Good
    expect(classifyChessComMoveV2(baseInput)).toBe('miss');

    // Missing M1 and walking into -M1 (e.g. 24.Nc4 missing Qe7#) is still Miss (✖) on Chess.com
    expect(
      classifyChessComMoveV2({
        ...baseInput,
        bestMateInPov: 1,
        playedWinPctPov: 0.1,
        oppMateIn: 1,
        cpLoss: 3000,
      }),
    ).toBe('miss');

    // Allowing a newly-created M2 when already down -8.5 pawns is Mistake (?), not Good
    expect(
      classifyChessComMoveV2({
        ...baseInput,
        bestMateInPov: null,
        beforeWinPctPov: 4.5,
        bestWinPctPov: 4.5,
        playedWinPctPov: 0.2,
        oppMateIn: 2,
        cpLoss: 600,
      }),
    ).toBe('mistake');

    // Small expected-points drop (~1.2% Win%, 18cp) in balanced position is Excellent (Xuất sắc)
    expect(
      classifyChessComMoveV2({
        ...baseInput,
        bestMateInPov: null,
        beforeWinPctPov: 52.0,
        bestWinPctPov: 52.0,
        playedWinPctPov: 50.8,
        cpLoss: 18,
        moverElo: 1500,
      }),
    ).toBe('excellent');
  });

  it(
    'matches Chess.com Diamond ground-truth on IM Eric Rosen London Tactical Game (15-ply Book, 15.Bd3!!, 16.Rxb5!!, 18.Bxh7+!!)',
    async () => {
      const rosenPgn = `[Event "Live Chess"]
[Site "Chess.com"]
[White "IMRosen"]
[Black "Opponent2866"]
[Result "1-0"]
[WhiteElo "2964"]
[BlackElo "2866"]

1. d4 d5 2. Bf4 Nf6 3. Nf3 c5 4. e3 Qb6 5. Nbd2 Qxb2 6. dxc5 Nc6 7. Rb1 Qc3 8. Bb5 e6 9. O-O Be7 10. e4 O-O 11. e5 Nd7 12. Nb3 Qb4 13. Nfd4 Nxd4 14. Nxd4 Qxc5 15. Bd3 b5 16. Rxb5 Qc7 17. Rb3 Nc5 18. Bxh7+ 1-0`;

      const report = await analyzeFullGamePgnWithStockfish(rosenPgn);
      const findPly = (ply: number) => report.moves[ply - 1];

      // Deep London book coverage through 4...Qb6 & 7.Rb1 Qc3 8.Bb5
      expect(findPly(8)?.quality).toBe('book');
      expect(findPly(15)?.quality).toBe('book');

      // 5...Qxb2 at 2866 Elo is Excellent/Good (never false-positive Tricky at Super-GM rating)
      expect(findPly(10)?.quality).not.toBe('tricky');

      // Three signature Brilliant sacrifices (15.Bd3!!, 16.Rxb5!!, 18.Bxh7+!!)
      expect(findPly(29)?.quality).toBe('brilliant');
      expect(findPly(31)?.quality).toBe('brilliant');
      expect(findPly(35)?.quality).toBe('brilliant');
      expect(report.whiteQualityCounts?.brilliant).toBeGreaterThanOrEqual(3);

      // Accuracy & Super-GM Game Rating alignment (Chess.com GT: White 89.4% / 3050, Black 79.9% / 2650)
      expect(Math.abs(report.whiteAccuracy - 89.4)).toBeLessThanOrEqual(6);
      expect(report.whiteEstimatedElo ?? 0).toBeGreaterThanOrEqual(2850);
    },
    60000,
  );

  it(
    'matches Chess.com Diamond ground-truth on GM Luis Paulo Supi Najdorf Brilliant Queen Sacrifice (17-ply Book & 16...Nxd5!!)',
    async () => {
      const supiPgn = `[Event "Live Chess"]
[Site "Chess.com"]
[White "Master2981"]
[Black "LPSupi"]
[Result "0-1"]
[WhiteElo "2981"]
[BlackElo "3082"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. f3 e5 7. Nb3 Be7 8. Be3 O-O 9. Qd2 Bd7 10. g4 a5 11. a4 Na6 12. g5 Nh5 13. Nd5 Nb4 14. Bb6 Bxg5 15. Qg2 Bh4+ 16. Kd1 Nxd5 17. Bxd8 Ne3+ 18. Kc1 Nxg2 19. Bxg2 Rfxd8 0-1`;

      const report = await analyzeFullGamePgnWithStockfish(supiPgn);
      // Sicilian Najdorf English Attack 1..9.Qd2 (17 plies) is Book on Chess.com
      expect(report.moves[10]?.quality).toBe('book'); // 6.f3
      expect(report.moves[16]?.quality).toBe('book'); // 9.Qd2
      // GM Supi's signature Queen sacrifice 16...Nxd5!! (ply 32 -> index 31)
      expect(report.moves[31]?.san).toBe('Nxd5');
      expect(report.moves[31]?.quality).toBe('brilliant');
      expect(report.blackQualityCounts?.brilliant).toBeGreaterThanOrEqual(1);
      expect(report.blackAccuracy).toBeGreaterThanOrEqual(92);
      expect(report.blackEstimatedElo ?? 0).toBeGreaterThanOrEqual(3100);
    },
    60000,
  );
});
