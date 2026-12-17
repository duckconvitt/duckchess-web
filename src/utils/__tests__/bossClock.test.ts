import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import {
  applyMoveClockIncrement,
  formatBossClockMs,
  hasSufficientMatingMaterial,
  resolveBossClockSpec,
} from '@/core/chess/bossClock';
import { CURRICULUM_STAGES } from '@/data/curriculum';
import { BOSS_TIME_CONTROL } from '@/shared/constants';

describe('Boss 5+1 Blitz Fischer Clock Rules', () => {
  it('defaults every Stage Boss to 5 minutes (300s) + 1 second increment (300+1)', () => {
    const spec = resolveBossClockSpec(null);
    expect(spec.initialTimeMs).toBe(300_000);
    expect(spec.incrementMs).toBe(1_000);
    expect(spec.shortLabelVi).toBe('5p + 1s');
    expect(spec.pgnHeader).toBe('300+1');
    expect(BOSS_TIME_CONTROL.initialTimeSec).toBe(300);
    expect(BOSS_TIME_CONTROL.incrementSec).toBe(1);
  });

  it('adds +1s increment after move completion and flags if clock reaches 0 before move', () => {
    // 5:00.0 -> spend 3.4s -> 4:56.6 + 1.0s = 297_600 ms
    const ok = applyMoveClockIncrement(300_000, 3_400, 1_000);
    expect(ok.expired).toBe(false);
    expect(ok.nextRemainingMs).toBe(297_600);

    // 0.8s left -> spend 0.9s -> flags at 0 (increment does NOT rescue an already-expired clock)
    const flagged = applyMoveClockIncrement(800, 900, 1_000);
    expect(flagged.expired).toBe(true);
    expect(flagged.nextRemainingMs).toBe(0);
  });

  it('formats standard MM:SS above 10s and tenths 0:0S.d below 10s', () => {
    expect(formatBossClockMs(300_000)).toBe('5:00');
    expect(formatBossClockMs(61_000)).toBe('1:01');
    expect(formatBossClockMs(9_450)).toBe('0:09.4');
    expect(formatBossClockMs(0)).toBe('0:00.0');
  });

  it('detects bare lone King insufficient mating material on timeout', () => {
    const startChess = new Chess();
    expect(hasSufficientMatingMaterial(startChess, 'b')).toBe(true);

    // White has King+Queen, Black has bare lone King: if White flags, Black can only draw, not win
    const bareBlackKing = new Chess('4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1');
    expect(hasSufficientMatingMaterial(bareBlackKing, 'b')).toBe(false);
    expect(hasSufficientMatingMaterial(bareBlackKing, 'w')).toBe(true);
  });

  it('configures all 8 curriculum Stage Bosses explicitly to 5 minutes + 1s increment (300+1)', () => {
    expect(CURRICULUM_STAGES).toHaveLength(8);
    for (const stage of CURRICULUM_STAGES) {
      expect(stage.boss.initialTimeSec).toBe(300);
      expect(stage.boss.incrementSec).toBe(1);
      const spec = resolveBossClockSpec(stage.boss);
      expect(spec.initialTimeMs).toBe(300_000);
      expect(spec.incrementMs).toBe(1_000);
      expect(spec.shortLabelVi).toBe('5p + 1s');
      expect(spec.pgnHeader).toBe('300+1');
    }
  });
});
