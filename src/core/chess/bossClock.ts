import type { Chess } from 'chess.js';
import { BOSS_TIME_CONTROL } from '@/shared/constants';
import type { StageBossConfig } from '@/shared/types';

export interface BossClockSpec {
  initialTimeMs: number;
  incrementMs: number;
  shortLabelVi: string;
  pgnHeader: string;
}

export function resolveBossClockSpec(boss?: StageBossConfig | null): BossClockSpec {
  const initSec = boss?.initialTimeSec ?? BOSS_TIME_CONTROL.initialTimeSec;
  const incSec = boss?.incrementSec ?? BOSS_TIME_CONTROL.incrementSec;
  const mins = Math.floor(initSec / 60);
  const remSec = initSec % 60;
  const baseLabel = remSec === 0 ? `${mins}p` : `${mins}p${remSec}s`;
  return {
    initialTimeMs: Math.max(1_000, Math.round(initSec * 1_000)),
    incrementMs: Math.max(0, Math.round(incSec * 1_000)),
    shortLabelVi: incSec > 0 ? `${baseLabel} + ${incSec}s` : baseLabel,
    pgnHeader: `${Math.round(initSec)}+${Math.round(incSec)}`,
  };
}

/**
 * Applies FIDE Fischer increment rules when a side completes a legal move:
 * - Elapsed thinking time is subtracted FIRST.
 * - If remaining time reaches <= 0 before the move finishes, the player flags (expired = true)
 *   and increment does NOT rescue an expired clock.
 * - Otherwise `incrementMs` (+1000ms) is added to the remaining clock.
 */
export function applyMoveClockIncrement(
  remainingBeforeTurnStartMs: number,
  elapsedThinkingMs: number,
  incrementMs: number = BOSS_TIME_CONTROL.incrementMs,
): { expired: boolean; nextRemainingMs: number } {
  const safeElapsed = Math.max(0, Math.round(elapsedThinkingMs));
  const afterElapsed = remainingBeforeTurnStartMs - safeElapsed;
  if (afterElapsed <= 0) {
    return { expired: true, nextRemainingMs: 0 };
  }
  return {
    expired: false,
    nextRemainingMs: afterElapsed + Math.max(0, Math.round(incrementMs)),
  };
}

/**
 * Returns true if `winnerSide` has enough material on the board to theoretically deliver checkmate
 * when the opponent runs out of time (FIDE timeout vs insufficient material rule).
 */
export function hasSufficientMatingMaterial(chess: Chess, winnerSide: 'w' | 'b'): boolean {
  const board = chess.board();
  let minorCount = 0;
  for (const row of board) {
    for (const cell of row) {
      if (!cell || cell.color !== winnerSide || cell.type === 'k') continue;
      if (cell.type === 'p' || cell.type === 'r' || cell.type === 'q') {
        return true;
      }
      if (cell.type === 'n' || cell.type === 'b') {
        minorCount += 1;
      }
    }
  }
  // Even a single minor piece can mate if opponent still has material that could self-block;
  // only a bare lone King (`minorCount === 0` and no P/R/Q) has strictly zero mating potential in online chess.
  return minorCount > 0;
}

/**
 * Formats milliseconds into `M:SS` (>= 10s) or `0:0S.d` tenths (< 10s, Chess.com blitz style).
 */
export function formatBossClockMs(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped === 0) return '0:00.0';
  if (clamped < 10_000) {
    const secs = Math.floor(clamped / 1_000);
    const tenths = Math.floor((clamped % 1_000) / 100);
    return `0:0${secs}.${tenths}`;
  }
  const totalSec = Math.ceil(clamped / 1_000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
