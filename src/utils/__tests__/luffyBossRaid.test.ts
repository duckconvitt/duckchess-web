import { describe, expect, it } from 'vitest';
import {
  computeBossMaterialDeficit,
  computeLuffyDifficultyTier,
  computeLuffyTargetGear,
  LUFFY_TIER_GEAR_ELOS,
} from '@/shared/luffyBossConfig';
import { getLuffyBossLineTextVi, LUFFY_CUE_POOLS } from '@/utils/luffyBossAudio';
// @ts-expect-error Node SQLite DB module used in Vitest integration tests
import { createDuckChessDatabase } from '../../../backend/duckchessDb.mjs';

const TWENTY_TWO_PLY_GAME_PGN = `
1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 7. Re1 a6 8. a4 Ba7 9. h3 Ne7 10. Nbd2 Ng6 11. Nf1 c6 0-1
`.trim();

const SCHOLARS_MATE_7_PLY_PGN = `
1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0
`.trim();

describe('Boss Luffy Evolving Raid Mode — Gear Curve, 10m Cooldown, Pity Scaling & Voice Reward', () => {
  it('evolves Gears accurately at move 10 (Gear 3), move 20 (Gear 4), move 30 (Gear 5) and early material deficit', () => {
    expect(computeLuffyTargetGear(0)).toBe(1);
    expect(computeLuffyTargetGear(18)).toBe(1); // 9 full moves -> Base
    expect(computeLuffyTargetGear(20)).toBe(3); // 10 full moves -> Gear 3
    expect(computeLuffyTargetGear(38)).toBe(3); // 19 full moves -> Gear 3
    expect(computeLuffyTargetGear(40)).toBe(4); // 20 full moves -> Gear 4
    expect(computeLuffyTargetGear(58)).toBe(4); // 29 full moves -> Gear 4
    expect(computeLuffyTargetGear(60)).toBe(5); // 30 full moves -> Gear 5

    // Early enraged Gear 4 when Boss loses Queen (9-pt deficit) after move 13
    const blackMissingQueenFen = 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 14';
    expect(computeBossMaterialDeficit(blackMissingQueenFen, 'b')).toBe(9);
    expect(computeLuffyTargetGear(28, 9)).toBe(4);
  });

  it('scales Pity Difficulty Tiers accurately on Attempt 1 (1500), Attempt 3 (1250), and Attempt 5 (1000 Elo)', () => {
    expect(computeLuffyDifficultyTier(0)).toBe(1); // Try #1
    expect(computeLuffyDifficultyTier(1)).toBe(1); // Try #2
    expect(computeLuffyDifficultyTier(2)).toBe(2); // Try #3 -> weaker than Try #1!
    expect(computeLuffyDifficultyTier(3)).toBe(2); // Try #4
    expect(computeLuffyDifficultyTier(4)).toBe(3); // Try #5 -> starts at 1000 Elo!
    expect(LUFFY_TIER_GEAR_ELOS[1]).toEqual({ 1: 1500, 3: 1700, 4: 2000, 5: 2300 });
    expect(LUFFY_TIER_GEAR_ELOS[2]).toEqual({ 1: 1250, 3: 1450, 4: 1700, 5: 1950 });
    expect(LUFFY_TIER_GEAR_ELOS[3]).toEqual({ 1: 1000, 3: 1250, 4: 1500, 5: 1750 });
  });

  it('has distinct non-overlapping winMaterial vs equalTrade pools across 12 situational categories', () => {
    const winSet = new Set<string>(LUFFY_CUE_POOLS.winMaterial);
    for (const tradeCue of LUFFY_CUE_POOLS.equalTrade) {
      expect(winSet.has(tradeCue)).toBe(false);
    }
    const allPooledCues = new Set(Object.values(LUFFY_CUE_POOLS).flat());
    expect(allPooledCues.size).toBeGreaterThanOrEqual(25);
    for (const cue of allPooledCues) {
      expect(getLuffyBossLineTextVi(cue).length).toBeGreaterThan(15);
    }
  });

  it('enforces 10-minute cooldown, blocks early-resign pity farming, rejects forged PGNs, and unlocks Voice Luffy on valid Checkmate', () => {
    const db = createDuckChessDatabase(':memory:');
    try {
      const { user } = db.registerAccount({
        username: 'strawhat_challenger',
        password: 'StrongPassword123!',
        displayName: 'Challenger',
        acceptTerms: true,
        acceptPrivacy: true,
      });

      const t0 = 1_800_000_000_000;
      const initial = db.getLuffyBossStatus(user.id, t0);
      expect(initial.difficultyTier).toBe(1);
      expect(initial.gearElos[1]).toBe(1500);
      expect(initial.voiceUnlocked).toBe(false);

      // 1. Start Attempt #1 -> immediately locks 10-minute cooldown
      const att1 = db.startLuffyBossChallenge(user.id, t0);
      expect(att1.difficultyTier).toBe(1);
      expect(att1.status.remainingCooldownSec).toBe(600);

      // Calling start again 3 minutes later MUST fail with 429 Cooldown
      expect(() => db.startLuffyBossChallenge(user.id, t0 + 3 * 60_000)).toThrow(/hồi sức/i);

      // Early resign on move 2 (4 plies) does NOT increment Pity counter!
      const earlyResign = db.completeLuffyBossChallenge(
        user.id,
        {
          attemptId: att1.attemptId,
          outcome: 'resign',
          pgn: '1. e4 e5 2. Nf3 Nc6 0-1',
          playerColor: 'w',
        },
        t0 + 30_000,
      );
      expect(earlyResign.pityIncremented).toBe(false);
      expect(earlyResign.status.validFailCount).toBe(0);

      // 2. Simulate 4 real fought losses (>= 20 plies, spaced > 10 minutes apart) to reach Attempt #3 (Tier 2) & Attempt #5 (Tier 3 = 1000 Elo)
      let clock = t0 + 11 * 60_000;
      for (let failIdx = 1; failIdx <= 4; failIdx += 1) {
        const started = db.startLuffyBossChallenge(user.id, clock);
        if (failIdx === 1 || failIdx === 2) expect(started.difficultyTier).toBe(1);
        if (failIdx === 3 || failIdx === 4) {
          expect(started.difficultyTier).toBe(2);
          expect(started.gearElos[1]).toBe(1250);
        }
        const done = db.completeLuffyBossChallenge(
          user.id,
          {
            attemptId: started.attemptId,
            outcome: 'loss',
            pgn: TWENTY_TWO_PLY_GAME_PGN,
            playerColor: 'w',
          },
          clock + 4 * 60_000,
        );
        expect(done.pityIncremented).toBe(true);
        expect(done.status.validFailCount).toBe(failIdx);
        clock += 15 * 60_000;
      }

      // 3. Attempt #5 now starts at 1000 Elo!
      const att5 = db.startLuffyBossChallenge(user.id, clock);
      expect(att5.difficultyTier).toBe(3);
      expect(att5.gearElos).toEqual({ 1: 1000, 3: 1250, 4: 1500, 5: 1750 });

      // Forged win claim without Checkmate on board MUST be rejected with 400!
      expect(() =>
        db.completeLuffyBossChallenge(
          user.id,
          {
            attemptId: att5.attemptId,
            outcome: 'win',
            pgn: TWENTY_TWO_PLY_GAME_PGN,
            playerColor: 'w',
          },
          clock + 60_000,
        ),
      ).toThrow(/chiếu hết hợp lệ/i);
      expect(db.getVoiceUnlockForUser(user.id, 'luffy').unlocked).toBe(false);

      // Genuine legal Checkmate PGN unlocks Voice Luffy permanently!
      const victory = db.completeLuffyBossChallenge(
        user.id,
        {
          attemptId: att5.attemptId,
          outcome: 'win',
          pgn: SCHOLARS_MATE_7_PLY_PGN,
          playerColor: 'w',
        },
        clock + 90_000,
      );
      expect(victory.voiceUnlocked).toBe(true);
      expect(victory.voiceNewlyUnlocked).toBe(true);
      expect(db.getVoiceUnlockForUser(user.id, 'luffy').unlocked).toBe(true);
      expect(
        db
          .getVoiceUnlocksForUser(user.id)
          .some((u: { voiceId: string }) => u.voiceId === 'luffy'),
      ).toBe(true);
    } finally {
      db.close();
    }
  });
});
