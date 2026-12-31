/**
 * Server-Side Tactical Puzzle UCI Solutions Map (316 verified entries).
 * Derived from `PUZZLE_AUTHORITATIVE_BANK` — NEVER bundled into client `src/`.
 */
import { PUZZLE_AUTHORITATIVE_BANK } from './puzzleAuthoritativeBank.mjs';

export const PUZZLE_SOLUTIONS_CATALOG = Object.fromEntries(
  PUZZLE_AUTHORITATIVE_BANK.map((p) => [
    p.id,
    p.totalSteps === 2 && Array.isArray(p.secondSolutionUci)
      ? [p.solutionUci, p.secondSolutionUci]
      : [p.solutionUci],
  ]),
);
