import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import {
  computeServerProgressionPatch,
  sanitizeAllowedProfilePatch,
} from '../../../cloudflare/securityGuard.mjs';
// @ts-expect-error Server-only authoritative 316-puzzle bank ESM module (imported in Vitest only, never in runtime src/)
import { PUZZLE_AUTHORITATIVE_BANK } from '../../../cloudflare/puzzleAuthoritativeBank.mjs';
import { computeMaterialSnapshot } from '@/components/CapturedMaterialStrip';
import {
  getActivePieceTheme,
  isPaidShopPieceTheme,
  setActivePieceTheme,
  setVerifiedOwnedShopPieceThemes,
} from '@/components/ChessPieces';
import { applyUciMove } from '@/core/chess/boardUtils';
import { isKnightJumpGeometry } from '@/core/coach/boardAnnotations';
import { chooseBotMove, evaluateBoardWhiteCp } from '@/core/engine/localEngine';
import { ENDGAME_DRILLS } from '@/data/endgameDrills';
import { OPENING_REPERTOIRE } from '@/data/openingRepertoire';
import { TACTICAL_MOTIF_META, TACTICAL_PUZZLES } from '@/data/tacticalPuzzles';
import type { BotPersonalityId, TacticalMotifCategory } from '@/shared/types';
import {
  detectEcoOpeningFromMoves,
  detectEcoOpeningFromPgn,
} from '@/utils/ecoOpeningDetector';

interface AuthoritativePuzzleRecord {
  id: string;
  titleVi: string;
  difficultyElo: number;
  motif: TacticalMotifCategory;
  motifLabelVi: string;
  fen: string;
  sideToMove: 'w' | 'b';
  promptVi: string;
  hintPieceVi: string;
  hintVi: string;
  solutionUci: string[];
  opponentReplyUci?: string;
  secondSolutionUci?: string[];
  explanationVi: string;
  totalSteps: 1 | 2;
}

describe('Practice Arena Data Banks, ECO Detector, Personalities & Server Progression', () => {
  it('validates all 316 Server Authoritative Puzzles for chess.js legality and ensures client TACTICAL_PUZZLES strips all answers', () => {
    const serverBank = PUZZLE_AUTHORITATIVE_BANK as AuthoritativePuzzleRecord[];
    expect(serverBank.length).toBe(316);
    expect(TACTICAL_PUZZLES.length).toBeGreaterThanOrEqual(84);

    // Client bundle bank must strip 100% of solutions ([CRITICAL-01])
    const clientIds = new Set<string>();
    for (const cp of TACTICAL_PUZZLES) {
      expect(clientIds.has(cp.id), `Duplicate client puzzle ID: ${cp.id}`).toBe(false);
      clientIds.add(cp.id);
      expect('solutionUci' in cp).toBe(false);
      expect('secondSolutionUci' in cp).toBe(false);
      expect('opponentReplyUci' in cp).toBe(false);
      expect('explanationVi' in cp).toBe(false);
      const chess = new Chess(cp.fen);
      expect(chess.turn(), `Client turn mismatch on ${cp.id}`).toBe(cp.sideToMove);
      expect(chess.isGameOver(), `Client puzzle already game over on ${cp.id}`).toBe(false);
    }

    const ids = new Set<string>();
    const countsByMotif: Record<TacticalMotifCategory, number> = {
      fork: 0,
      pin: 0,
      skewer: 0,
      discovered: 0,
      deflection: 0,
      back_rank: 0,
      mating_net: 0,
    };
    let twoMoveCount = 0;
    const bannedRawJargon = /\b(?:legal|CPR|fork|skewer|deflection)\b/i;

    for (const p of serverBank) {
      expect(ids.has(p.id), `Duplicate puzzle ID: ${p.id}`).toBe(false);
      ids.add(p.id);
      expect(TACTICAL_MOTIF_META[p.motif]).toBeDefined();
      countsByMotif[p.motif] += 1;

      expect(p.difficultyElo).toBeGreaterThanOrEqual(350);
      expect(p.difficultyElo).toBeLessThanOrEqual(2000);

      const chess = new Chess(p.fen);
      expect(chess.turn(), `Turn mismatch on ${p.id}`).toBe(p.sideToMove);
      expect(chess.isGameOver(), `Already game over on ${p.id}`).toBe(false);

      expect(p.solutionUci.length).toBeGreaterThan(0);
      for (const sol of p.solutionUci) {
        const sim = new Chess(p.fen);
        const mv = applyUciMove(sim, sol);
        expect(mv, `Illegal solutionUci ${sol} on ${p.id}`).not.toBeNull();
      }

      if (p.opponentReplyUci && p.secondSolutionUci && p.secondSolutionUci.length > 0) {
        twoMoveCount += 1;
        const sim = new Chess(p.fen);
        expect(applyUciMove(sim, p.solutionUci[0])).not.toBeNull();
        expect(
          applyUciMove(sim, p.opponentReplyUci),
          `Illegal opponentReplyUci ${p.opponentReplyUci} on ${p.id}`,
        ).not.toBeNull();
        for (const sol2 of p.secondSolutionUci) {
          const sim2 = new Chess(sim.fen());
          expect(
            applyUciMove(sim2, sol2),
            `Illegal secondSolutionUci ${sol2} on ${p.id}`,
          ).not.toBeNull();
        }
      }

      const combinedText = `${p.titleVi} ${p.promptVi} ${p.hintPieceVi} ${p.hintVi} ${p.explanationVi}`;
      expect(
        bannedRawJargon.test(combinedText),
        `Raw English jargon found in ${p.id}: ${combinedText}`,
      ).toBe(false);
    }

    for (const key of Object.keys(countsByMotif) as TacticalMotifCategory[]) {
      expect(countsByMotif[key], `Insufficient puzzles for motif ${key}`).toBeGreaterThanOrEqual(
        10,
      );
    }
    expect(twoMoveCount).toBeGreaterThanOrEqual(28);
  });

  it('locks paid shop piece themes (sweet & wizard) against unverified localStorage / store bypass ([HIGH-04])', () => {
    expect(isPaidShopPieceTheme('sweet')).toBe(true);
    expect(isPaidShopPieceTheme('wizard')).toBe(true);
    expect(isPaidShopPieceTheme('neo')).toBe(false);
    expect(isPaidShopPieceTheme('wood')).toBe(false);

    // Fail-closed when verified ownership is empty
    setVerifiedOwnedShopPieceThemes([]);
    setActivePieceTheme('sweet');
    expect(getActivePieceTheme()).toBe('neo');
    setActivePieceTheme('wizard');
    expect(getActivePieceTheme()).toBe('neo');

    // Free theme remains selectable without ownership
    setActivePieceTheme('wood');
    expect(getActivePieceTheme()).toBe('wood');

    // Granting verified ownership for 'sweet' unlocks 'sweet' while keeping 'wizard' clamped to 'neo'
    setVerifiedOwnedShopPieceThemes(['sweet']);
    setActivePieceTheme('sweet');
    expect(getActivePieceTheme()).toBe('sweet');
    setActivePieceTheme('wizard');
    expect(getActivePieceTheme()).toBe('neo');

    // Revoking / fail-closing verified ownership immediately downgrades equipped paid theme back to 'neo'
    setVerifiedOwnedShopPieceThemes(['sweet']);
    setActivePieceTheme('sweet');
    expect(getActivePieceTheme()).toBe('sweet');
    setVerifiedOwnedShopPieceThemes([]);
    expect(getActivePieceTheme()).toBe('neo');
  });

  it('validates all 8 Opening Repertoire trees, strategic arrows, and Trap refutations', () => {
    expect(OPENING_REPERTOIRE.length).toBe(8);
    expect(OPENING_REPERTOIRE.filter((o) => o.playerSide === 'w').length).toBe(4);
    expect(OPENING_REPERTOIRE.filter((o) => o.playerSide === 'b').length).toBe(4);

    for (const op of OPENING_REPERTOIRE) {
      expect(op.steps.length).toBeGreaterThanOrEqual(8);
      expect(op.keyIdeasVi.length).toBeGreaterThanOrEqual(3);

      const board = new Chess();
      op.steps.forEach((st, idx) => {
        expect(st.ply).toBe(idx + 1);
        const moved = applyUciMove(board, st.uci);
        expect(moved, `Illegal step ${st.uci} in ${op.id}`).not.toBeNull();
        expect(moved?.san).toBe(st.san);

        for (const arr of st.arrows ?? []) {
          if (isKnightJumpGeometry(arr.from, arr.to)) {
            expect(arr.isKnightL, `Knight arrow missing isKnightL in ${op.id} ply ${st.ply}`).toBe(
              true,
            );
          }
        }
      });

      // Validate trap branch & refutation
      const trapBoard = new Chess();
      const prefixCount = op.trap.triggerPly - 1;
      for (let i = 0; i < prefixCount; i += 1) {
        expect(applyUciMove(trapBoard, op.steps[i].uci)).not.toBeNull();
      }
      const badMoved = applyUciMove(trapBoard, op.trap.badMoveUci);
      expect(badMoved, `Illegal trap badMoveUci in ${op.id}`).not.toBeNull();
      expect(badMoved?.san).toBe(op.trap.badMoveSan);

      expect(op.trap.refutationUcis.length).toBeGreaterThan(0);
      expect(op.trap.refutationUcis.length).toBe(op.trap.refutationSans.length);
      op.trap.refutationUcis.forEach((refUci, rIdx) => {
        const refMoved = applyUciMove(trapBoard, refUci);
        expect(refMoved, `Illegal refutation ${refUci} in ${op.id}`).not.toBeNull();
        expect(refMoved?.san).toBe(op.trap.refutationSans[rIdx]);
      });
    }
  });

  it('validates all 6 Endgame Drills and ECO Opening Detector transposition accuracy', () => {
    expect(ENDGAME_DRILLS.length).toBe(6);
    for (const eg of ENDGAME_DRILLS) {
      expect(/^eg-[a-z0-9_-]{2,32}$/.test(eg.id)).toBe(true);
      const c = new Chess(eg.fen);
      expect(c.turn()).toBe(eg.playerSide);
      expect(c.isGameOver()).toBe(false);
      expect(eg.keyTechniqueVi.length).toBeGreaterThanOrEqual(2);
    }

    const italian = detectEcoOpeningFromMoves(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']);
    expect(italian).not.toBeNull();
    expect(italian?.ecoCode.startsWith('C5')).toBe(true);

    // Transposition order: 1. Nf3 Nc6 2. e4 e5 3. Bc4 Bc5
    const transposedItalian = detectEcoOpeningFromMoves([
      'g1f3',
      'b8c6',
      'e2e4',
      'e7e5',
      'f1c4',
      'f8c5',
    ]);
    expect(transposedItalian?.ecoCode).toBe(italian?.ecoCode);

    const sicilianPgn = detectEcoOpeningFromPgn('1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6');
    expect(sicilianPgn).not.toBeNull();
    expect(sicilianPgn?.ecoCode.startsWith('B')).toBe(true);
  });

  it('computes captured pieces snapshot, 4 bot personalities, and endgame passed-pawn bonuses', () => {
    const startSnap = computeMaterialSnapshot(new Chess().fen());
    expect(startSnap.capturedByWhite).toHaveLength(0);
    expect(startSnap.capturedByBlack).toHaveLength(0);
    expect(startSnap.whiteAdvPoints).toBe(0);

    const c = new Chess();
    c.move('e4');
    c.move('d5');
    c.move('exd5');
    const afterPawnCap = computeMaterialSnapshot(c.fen());
    expect(afterPawnCap.capturedByWhite).toEqual(['p']);
    expect(afterPawnCap.whiteAdvPoints).toBe(1);

    const personalities: BotPersonalityId[] = ['coach', 'aggressive', 'solid', 'tricky'];
    for (const pid of personalities) {
      const cand = chooseBotMove(
        'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
        1250,
        pid,
      );
      expect(cand).not.toBeNull();
      const verify = new Chess(
        'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
      );
      expect(applyUciMove(verify, cand!.uci)).not.toBeNull();
    }

    // Passed pawn on 7th rank evaluates higher than blocked/back pawn
    const passed7th = evaluateBoardWhiteCp(new Chess('8/4P3/8/3k4/8/3K4/8/8 w - - 0 1'));
    const passed3rd = evaluateBoardWhiteCp(new Chess('8/8/8/3k4/8/3KP3/8/8 w - - 0 1'));
    expect(passed7th).toBeGreaterThan(passed3rd + 100);
  });

  it('enforces bounded server-authoritative progression for Practice, Openings, and Mistake Clinic', () => {
    const safeCosmetic = sanitizeAllowedProfilePatch(
      {},
      { sfxMuted: true, eloRating: 2800, xp: 999999 },
    );
    expect(safeCosmetic.sfxMuted).toBe(true);
    expect(safeCosmetic.eloRating).toBeUndefined();
    expect(safeCosmetic.xp).toBeUndefined();

    let userState: Record<string, unknown> = {
      eloRating: 800,
      xp: 100,
      streak: 2,
      unlockedStageIds: ['stage-0'],
      completedLessonIds: [],
    };

    const rushPatch = computeServerProgressionPatch(userState, {
      action: 'record_practice_session',
      mode: 'blitz_3m',
      score: 14,
      puzzlesSolved: 14,
    });
    expect(rushPatch.puzzleBestBlitz).toBe(14);
    expect(Number(rushPatch.xp)).toBe(135); // +35 XP max per session
    userState = { ...userState, ...rushPatch };

    const openingPatch1 = computeServerProgressionPatch(userState, {
      action: 'complete_opening_drill',
      openingId: 'italian-giuoco-piano',
    });
    expect(openingPatch1.masteredOpeningIds).toEqual(['italian-giuoco-piano']);
    expect(Number(openingPatch1.xp)).toBe(160); // +25 XP on first mastery
    userState = { ...userState, ...openingPatch1 };

    const openingPatchRepeat = computeServerProgressionPatch(userState, {
      action: 'complete_opening_drill',
      openingId: 'italian-giuoco-piano',
    });
    expect(openingPatchRepeat.masteredOpeningIds).toEqual(['italian-giuoco-piano']);
    expect(Number(openingPatchRepeat.xp)).toBe(165); // +5 XP review only
    userState = { ...userState, ...openingPatchRepeat };

    const clinicPatch = computeServerProgressionPatch(userState, {
      action: 'complete_mistake_clinic',
      mistakesFixed: 4,
    });
    expect(Number(clinicPatch.xp)).toBe(191); // +26 XP (10 + 4*4)
    const quests = clinicPatch.dailyQuestProgress as {
      puzzlesSolved: number;
      gamesOrClinicsDone: number;
      lessonsOrOpeningsDone: number;
    };
    expect(quests.puzzlesSolved).toBe(14);
    expect(quests.gamesOrClinicsDone).toBe(1);
    expect(quests.lessonsOrOpeningsDone).toBe(2);
  });
});
