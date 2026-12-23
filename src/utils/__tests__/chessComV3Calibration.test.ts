import { describe, expect, it } from 'vitest';
import {
  analyzeFullGamePgnWithStockfish,
  analyzeSingleMoveWithStockfish,
} from '@/core/chesscom/chessComService';
import {
  classifyChessComMoveV2,
  computeEloLeniency,
  computeGameAccuracy,
} from '@/core/engine/seeAndWinProb';

describe('Chess.com Game Review V3 & Tricky (!?) Calibration Suite (Stockfish 19 NNUE)', () => {
  it(
    'calibrates Paul Morphy Paris Opera Game (1858): 10.Nxb5!!, 13.Rxd7!!, 16.Qb8+!! and non-book CAPS2 accuracy',
    async () => {
      const operaPgn = `[Event "Paris Opera Game 1858"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

      const report = await analyzeFullGamePgnWithStockfish(operaPgn);
      const findMove = (moveNumber: number, side: 'w' | 'b') =>
        report.moves.find((m) => m.moveNumber === moveNumber && m.side === side);

      expect(findMove(3, 'b')?.quality).not.toBe('tricky');
      expect(findMove(9, 'b')?.quality).toMatch(/^(mistake|blunder|inaccuracy)$/);
      expect(findMove(10, 'w')?.quality).toBe('brilliant');
      expect(findMove(13, 'w')?.quality).toBe('brilliant');
      expect(findMove(14, 'w')?.quality).toBe('great');
      expect(findMove(16, 'w')?.quality).toBe('brilliant');
      expect(findMove(17, 'w')?.quality).toBe('best');
      expect(report.whiteQualityCounts?.brilliant).toBeGreaterThanOrEqual(3);
      expect(report.whiteAccuracy).toBeGreaterThanOrEqual(92);
    },
    60000,
  );

  it(
    'calibrates Englund Gambit Trap Miniature: 5...Qxb2!? (Tricky), 6.Bc3?? (Blunder), 8...Qc1# (Best) + purple arrows & CAPS2',
    async () => {
      const englundPgn = `[Event "Englund Gambit Trap"]
[White "ClubWhite"]
[Black "TrapMaster"]
[WhiteElo "1150"]
[BlackElo "1180"]
[Result "0-1"]

1. d4 e5 2. dxe5 Nc6 3. Nf3 Qe7 4. Bf4 Qb4+ 5. Bd2 Qxb2 6. Bc3 Bb4 7. Qd2 Bxc3 8. Qxc3 Qc1# 0-1`;

      const report = await analyzeFullGamePgnWithStockfish(englundPgn);
      const qxb2 = report.moves.find((m) => m.moveNumber === 5 && m.side === 'b');
      const bc3 = report.moves.find((m) => m.moveNumber === 6 && m.side === 'w');
      const bb4 = report.moves.find((m) => m.moveNumber === 6 && m.side === 'b');
      const qc1Mate = report.moves.find((m) => m.moveNumber === 8 && m.side === 'b');

      expect(qxb2?.san).toBe('Qxb2');
      expect(qxb2?.quality).toBe('tricky');
      // Chess.com CAPS2 rule: Tricky (!?) does NOT get artificial 100% Best/Brilliant inflation
      expect(qxb2?.moveAccuracy ?? 100).toBeLessThan(99.5);
      expect(qxb2?.coachSpeechVi.toLowerCase()).toContain('hiểm hóc');
      expect(qxb2?.coachArrows?.some((a) => a.color === 'purple')).toBe(true);

      expect(bc3?.quality).toBe('blunder');
      expect(['great', 'best']).toContain(bb4?.quality);
      expect(qc1Mate?.quality).toBe('best');
      expect(report.blackQualityCounts?.tricky).toBeGreaterThanOrEqual(1);
    },
    60000,
  );

  it(
    'calibrates Traxler Counterattack (Wilkes-Barre): 4...Bc5!? (Tricky) & 5...Bxf2+!! (sub-50% Brilliant sacrifice)',
    async () => {
      const traxlerPgn = `[Event "Traxler Wilkes-Barre Counterattack"]
[White "Attacker1200"]
[Black "Traxler1200"]
[WhiteElo "1200"]
[BlackElo "1200"]
[Result "0-1"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 Bc5 5. Nxf7 Bxf2+ 6. Kxf2 Nxe4+ 7. Kg1 Qh4 8. Nxh8 Qf2# 0-1`;

      const report = await analyzeFullGamePgnWithStockfish(traxlerPgn);
      const bc5 = report.moves.find((m) => m.moveNumber === 4 && m.side === 'b');
      const bxf2 = report.moves.find((m) => m.moveNumber === 5 && m.side === 'b');
      const nxe4 = report.moves.find((m) => m.moveNumber === 6 && m.side === 'b');
      const qh4 = report.moves.find((m) => m.moveNumber === 7 && m.side === 'b');
      const nxh8Blunder = report.moves.find((m) => m.moveNumber === 8 && m.side === 'w');
      const qf2Mate = report.moves.find((m) => m.moveNumber === 8 && m.side === 'b');

      expect(bc5?.san).toBe('Bc5');
      expect(bc5?.quality).toBe('tricky');
      expect(bxf2?.san).toBe('Bxf2+');
      expect(bxf2?.quality).toBe('brilliant');
      expect(['great', 'best']).toContain(nxe4?.quality);
      expect(['brilliant', 'great', 'best']).toContain(qh4?.quality);
      expect(nxh8Blunder?.quality).toBe('blunder');
      expect(qf2Mate?.quality).toBe('best');
    },
    60000,
  );

  it(
    'calibrates Stafford Gambit Rosen Trap: 6.Bg5?? (Blunder), 6...Nxe4!!/★, 8...Bg4# (Best)',
    async () => {
      const staffordPgn = `[Event "Stafford Gambit Rosen Trap"]
[White "GreedyWhite"]
[Black "EricRosenFan"]
[WhiteElo "1100"]
[BlackElo "1150"]
[Result "0-1"]

1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nc6 4. Nxc6 dxc6 5. d3 Bc5 6. Bg5 Nxe4 7. Bxd8 Bxf2+ 8. Ke2 Bg4# 0-1`;

      const report = await analyzeFullGamePgnWithStockfish(staffordPgn);
      const bg5 = report.moves.find((m) => m.moveNumber === 6 && m.side === 'w');
      const nxe4 = report.moves.find((m) => m.moveNumber === 6 && m.side === 'b');
      const bg4Mate = report.moves.find((m) => m.moveNumber === 8 && m.side === 'b');

      expect(bg5?.quality).toBe('blunder');
      expect(['brilliant', 'great', 'best']).toContain(nxe4?.quality);
      expect(bg4Mate?.quality).toBe('best');
    },
    60000,
  );

  it(
    'classifies canonical Chess.com Tricky (!?) datasheet positions (Fishing Pole 4...Ng4!? & 5...h5!?, Fried Liver 6.Nxf7!!/!?, Blackburne 3...Nd4!?, Englund 5...Qxb2!?)',
    async () => {
      // 1. Ruy Lopez Fishing Pole Trap: 5...h5!? leaving Ng4 en prise
      const fishingPoleH5 = await analyzeSingleMoveWithStockfish(
        'r1bqkb1r/pppp1ppp/2n5/1B2p3/4P1n1/5N1P/PPPP1PP1/RNBQ1RK1 b kq - 0 5',
        'h5',
        { moverElo: 1250 },
      );

      // 2. Ruy Lopez Fishing Pole Entry: 4...Ng4!? targeting f2 instead of 4...Nxe4
      const fishingPoleNg4 = await analyzeSingleMoveWithStockfish(
        'r1bqkb1r/pppp1ppp/2n2n2/1B2p3/4P3/5N2/PPPP1PPP/RNBQ1RK1 b kq - 5 4',
        'Ng4',
        { moverElo: 1250 },
      );

      // 3. Two Knights Fried Liver Sacrifice: 6.Nxf7!! / !?
      const friedLiver = await analyzeSingleMoveWithStockfish(
        'r1bqkb1r/ppp2ppp/2n5/3np1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq - 0 6',
        'Nxf7',
        { moverElo: 1250 },
      );

      // 4. Blackburne Shilling Gambit: 3...Nd4!?
      const blackburne = await analyzeSingleMoveWithStockfish(
        'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
        'Nd4',
        { moverElo: 1150 },
      );

      // 5. Englund Gambit Poisoned b2 Trap (single-move mode): 5...Qxb2!?
      const englundQxb2 = await analyzeSingleMoveWithStockfish(
        'r1b1kbnr/pppp1ppp/2n5/4P3/1q6/5N2/PPPB1PPP/RN1QKB1R b KQkq - 2 5',
        'Qxb2',
        { moverElo: 1180 },
      );

      expect(fishingPoleH5.analysis?.quality).toBe('tricky');
      expect(fishingPoleNg4.analysis?.quality).toBe('tricky');
      expect(['tricky', 'brilliant']).toContain(friedLiver.analysis?.quality);
      expect(blackburne.analysis?.quality).toBe('tricky');
      expect(englundQxb2.analysis?.quality).toBe('tricky');
    },
    60000,
  );

  it(
    'enforces Chess.com anti-routine exclusions (passive retreats & pure hangs are NEVER Tricky) and rating-dependent L(elo) + CAPS2 Book exclusion',
    async () => {
      // Passive retreat under pawn attack (5...h6 6.Nf3) must NEVER be Tricky
      const passiveRetreat = await analyzeSingleMoveWithStockfish(
        'r1bqkb1r/ppp2pp1/2np1n1p/4p1N1/2B1P3/2N5/PPPP1PPP/R1BQK2R w KQkq - 0 6',
        'Nf3',
        { moverElo: 1100 },
      );
      expect(passiveRetreat.analysis?.quality).not.toBe('tricky');

      // Hanging Queen for free (1.e4 e5 2.Qh5 Nc6 3.Qg6??) must be Blunder, NEVER Tricky
      const queenHang = await analyzeSingleMoveWithStockfish(
        'r1bqkbnr/pppp1ppp/2n5/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 2 3',
        'Qg6',
        { moverElo: 1100 },
      );
      expect(queenHang.analysis?.quality).toBe('blunder');

      // Rating scaling L(elo): 700 Elo > 1500 Elo > 2300 Elo
      expect(computeEloLeniency(700)).toBeGreaterThan(computeEloLeniency(1500));
      expect(computeEloLeniency(1500)).toBeGreaterThan(computeEloLeniency(2300));

      // A -13.5% Win% speculative gambit is Tricky (!?) at 750 Elo (L≈1.15) but Inaccuracy/Mistake at 2350 Elo (L=0.85)
      const sharedSpeculativeInput = {
        inBook: false,
        isCheckmate: false,
        playedUci: 'g5f7',
        bestUci: 'd2d4',
        cpLoss: 145,
        beforeWinPctPov: 52,
        bestWinPctPov: 52,
        playedWinPctPov: 38.5,
        secondBestWinPctPov: 49,
        legalMoveCount: 28,
        sacrifice: {
          kind: 'direct' as const,
          sacrificedPiece: 'n' as const,
          sacrificedSquare: 'f7' as const,
          netSacrificeCp: 200,
        },
        playedMateInPov: null,
        preMaterialLeadPovCp: 0,
        hadNonSacMateIn1: false,
        isRoutineRecapture: false,
        isUndefendedFreeCapture: false,
        isUnderpromotion: false,
        hasFailingAlternativeCapture: false,
        oppSharpness: 16,
        oppMateIn: null,
        trickySignals: {
          wasInCheck: false,
          isPassiveRetreat: false,
          sameThreatAsBest: false,
          oppEatsMovedPieceForFree: false,
          oppBestIsTrivialEvasion: false,
          createsTacticalThreat: true,
          isKingZoneSacrificeOrCounterTrap: true,
        },
      };

      expect(classifyChessComMoveV2({ ...sharedSpeculativeInput, moverElo: 750 })).toBe('tricky');
      expect(['inaccuracy', 'mistake']).toContain(
        classifyChessComMoveV2({ ...sharedSpeculativeInput, moverElo: 2350 }),
      );

      // CAPS2 Book exclusion: 8 book plies at 100% + 2 blunder plies at 15% must NOT inflate accuracy above 40%
      const winPcts = [50, 51, 50, 52, 50, 51, 50, 52, 50, 12, 15];
      const withBookExcluded = computeGameAccuracy(winPcts, [
        { plyIdx: 0, acc: 100, isBook: true },
        { plyIdx: 2, acc: 100, isBook: true },
        { plyIdx: 4, acc: 100, isBook: true },
        { plyIdx: 6, acc: 100, isBook: true },
        { plyIdx: 8, acc: 15, isBook: false },
        { plyIdx: 10, acc: 15, isBook: false },
      ]);
      expect(withBookExcluded).toBeLessThan(35);
    },
    60000,
  );
});
