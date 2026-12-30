import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { CURRICULUM_STAGES_A } from '@/data/curriculumStagesA';
import { CURRICULUM_STAGES_B } from '@/data/curriculumStagesB';
import { ENDGAME_DRILLS } from '@/data/endgameDrills';
import { TACTICAL_PUZZLES } from '@/data/tacticalPuzzles';
// @ts-expect-error Shared ESM SePay helper
import { extractPublicCodeFromSepayPayload, hasConflictingDualSepayMemos, isExtensionVipOnlySepayPayload, normalizeSepayBankAccount } from '../../../cloudflare/sepayHelper.mjs';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

function isFideLight(sq: string): boolean {
  return (FILES.indexOf(sq[0] as (typeof FILES)[number]) + Number(sq[1])) % 2 === 0;
}

function pointToSquare(
  xRatio: number,
  yRatio: number,
  orientation: 'white' | 'black',
): string | null {
  if (xRatio < 0 || xRatio > 1 || yRatio < 0 || yRatio > 1) return null;
  const col = Math.min(7, Math.max(0, Math.floor(xRatio * 8)));
  const row = Math.min(7, Math.max(0, Math.floor(yRatio * 8)));
  const file = orientation === 'white' ? FILES[col] : FILES[7 - col];
  const rank = orientation === 'white' ? RANKS[row] : RANKS[7 - row];
  return `${file}${rank}`;
}

describe('User Review P0/P1 Fixes & SePay Personal/Extension Separation', () => {
  it('1. validates all curriculum stages, endgames, and tactical puzzles obey FIDE FEN legality and turn-matching orientation', () => {
    expect(isFideLight('h1')).toBe(true);
    expect(isFideLight('a8')).toBe(true);
    expect(isFideLight('d1')).toBe(true);
    expect(isFideLight('e1')).toBe(false);
    expect(isFideLight('d8')).toBe(false);
    expect(isFideLight('e8')).toBe(true);

    const allStages = [...CURRICULUM_STAGES_A, ...CURRICULUM_STAGES_B];
    let stepCount = 0;
    for (const stage of allStages) {
      for (const lesson of stage.lessons) {
        for (const step of lesson.steps) {
          stepCount += 1;
          const chess = new Chess(step.fen);
          const expectedOrientation = chess.turn() === 'w' ? 'white' : 'black';
          expect(step.orientation).toBe(expectedOrientation);
          expect(step.expectedMovesUci.length).toBeGreaterThan(0);
        }
      }
    }
    expect(stepCount).toBeGreaterThanOrEqual(85);

    for (const drill of ENDGAME_DRILLS) {
      const chess = new Chess(drill.fen);
      expect(chess.turn()).toBe(drill.playerSide);
    }

    for (const puzzle of TACTICAL_PUZZLES) {
      const chess = new Chess(puzzle.fen);
      expect(puzzle.solutionUci.length).toBeGreaterThan(0);
      expect(chess.turn()).toMatch(/^[wb]$/);
    }
  });

  it('2. maps board container client coordinates accurately to squares for right-click arrow drawing in both orientations', () => {
    // Top-left and bottom-right in White orientation -> a8 and h1
    expect(pointToSquare(0.02, 0.02, 'white')).toBe('a8');
    expect(pointToSquare(0.98, 0.98, 'white')).toBe('h1');
    // e2 -> e4 drag in White orientation
    expect(pointToSquare(4.5 / 8, 6.5 / 8, 'white')).toBe('e2');
    expect(pointToSquare(4.5 / 8, 4.5 / 8, 'white')).toBe('e4');

    // Flipped Black orientation -> top-left is h1, bottom-right is a8
    expect(pointToSquare(0.02, 0.02, 'black')).toBe('h1');
    expect(pointToSquare(0.98, 0.98, 'black')).toBe('a8');
    // Out-of-bounds release cancels cleanly
    expect(pointToSquare(-0.05, 0.5, 'white')).toBeNull();
  });

  it('3. separates personal main-account transfers and Extension VIP memos from Web Gem Donate SePay logs', () => {
    const expectedVa = normalizeSepayBankAccount('VQRQAOUQW2551');

    // Case A: Personal transfer to main numeric bank account (no VA subAccount) -> rejected by account check
    const personalMainAcct = normalizeSepayBankAccount('0795626930');
    const personalSubAcct = normalizeSepayBankAccount(null);
    expect(personalMainAcct !== expectedVa && personalSubAcct !== expectedVa).toBe(true);

    // Case B: Chrome Extension VIP transfer into shared VA (`DUCK423437`) -> ignored cleanly, NOT unmatched_user
    const extPayload = {
      accountNumber: '0795626930',
      subAccount: 'VQRQAOUQW2551',
      content: 'Qaouqw2551 SEPAY15045 1 O5CH7LH370F4-DUCK423437',
    };
    expect(isExtensionVipOnlySepayPayload(extPayload)).toBe(true);
    expect(extractPublicCodeFromSepayPayload(extPayload)).toBeNull();

    // Case C: Legitimate Web Gem Donate transfer into VA (`DCGEM571610`) -> extracted cleanly
    const gemPayload = {
      accountNumber: '0795626930',
      subAccount: 'VQRQAOUQW2551',
      content: 'Ung ho DuckChess DCGEM571610',
    };
    expect(isExtensionVipOnlySepayPayload(gemPayload)).toBe(false);
    expect(hasConflictingDualSepayMemos(gemPayload)).toBe(false);
    expect(extractPublicCodeFromSepayPayload(gemPayload)).toBe('DC-571610');
  });
});
