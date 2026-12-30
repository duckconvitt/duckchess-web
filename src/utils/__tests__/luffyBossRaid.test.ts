import { Chess } from 'chess.js';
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

const TIER3_AUTHORITATIVE_WIN_WHITE_UCIS = [
  'b1c3',
  'g1f3',
  'd2d4',
  'e2e4',
  'f3e5',
  'c3e4',
  'e5f7',
  'e4c5',
  'c5b7',
  'b7d8',
  'c1e3',
  'd4e5',
  'f2e3',
  'a1d1',
  'f1c4',
];

describe('Boss Luffy Evolving Raid Mode — Gear Curve, 20m Cooldown, Pity Scaling & Voice Reward', () => {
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

  it('enforces 20-minute cooldown, blocks early-resign pity farming, rejects forged PGNs, and unlocks Voice Luffy on valid Checkmate', () => {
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

      // 1. Start Attempt #1 -> cooldown is NOT running during the live match (0s)
      const att1 = db.startLuffyBossChallenge(user.id, t0);
      expect(att1.difficultyTier).toBe(1);
      expect(att1.status.remainingCooldownSec).toBe(0);

      // Calling start again mid-match (or F5 bypass attempt) MUST seal the abandoned attempt and fail with 429!
      const att1CheckDupDb = createDuckChessDatabase(':memory:');
      try {
        const { user: u2 } = att1CheckDupDb.registerAccount({
          username: 'f5_bypasser',
          password: 'StrongPassword123!',
          displayName: 'Bypasser',
          acceptTerms: true,
          acceptPrivacy: true,
        });
        att1CheckDupDb.startLuffyBossChallenge(u2.id, t0);
        expect(() => att1CheckDupDb.startLuffyBossChallenge(u2.id, t0 + 15 * 60_000)).toThrow(
          /hồi sức/i,
        );
      } finally {
        att1CheckDupDb.close();
      }

      // Early resign on move 2 (or forged 22-ply PGN without authoritative server moves!) does NOT increment Pity counter,
      // AND starts the full 20-minute (1200s) cooldown strictly at the moment the match ends (`t0 + 30_000`)!
      db.playLuffyBossMove(user.id, { attemptId: att1.attemptId, moveUci: 'e2e4' }, t0 + 2_000, () => 0);
      db.playLuffyBossMove(user.id, { attemptId: att1.attemptId, moveUci: 'g1f3' }, t0 + 4_000, () => 0);
      const earlyResign = db.completeLuffyBossChallenge(
        user.id,
        {
          attemptId: att1.attemptId,
          outcome: 'resign',
          pgn: TWENTY_TWO_PLY_GAME_PGN,
          playerColor: 'w',
        },
        t0 + 30_000,
      );
      expect(earlyResign.pityIncremented).toBe(false);
      expect(earlyResign.status.validFailCount).toBe(0);
      expect(earlyResign.status.remainingCooldownSec).toBe(1200);

      // 19 minutes after match start (only 18.5m after match end at t0 + 30s) MUST STILL be on cooldown!
      expect(() => db.startLuffyBossChallenge(user.id, t0 + 19 * 60_000)).toThrow(/hồi sức/i);

      // 2. Simulate 4 real fought losses (>= 20 authoritative plies via playLuffyBossMove, spaced > 20m after each game's END)
      let clock = t0 + 21 * 60_000;
      for (let failIdx = 1; failIdx <= 4; failIdx += 1) {
        const started = db.startLuffyBossChallenge(user.id, clock);
        if (failIdx === 1 || failIdx === 2) expect(started.difficultyTier).toBe(1);
        if (failIdx === 3 || failIdx === 4) {
          expect(started.difficultyTier).toBe(2);
          expect(started.gearElos[1]).toBe(1250);
        }
        let curFen = new Chess().fen();
        for (let turnNo = 0; turnNo < 10; turnNo += 1) {
          const c = new Chess(curFen);
          const nonMateMove = c
            .moves({ verbose: true })
            .find((m) => !m.san.includes('#'));
          expect(nonMateMove).toBeDefined();
          const uci = `${nonMateMove!.from}${nonMateMove!.to}${nonMateMove!.promotion || ''}`;
          const stepOut = db.playLuffyBossMove(
            user.id,
            { attemptId: started.attemptId, moveUci: uci },
            clock + (turnNo + 1) * 3_000,
            () => 0,
          );
          curFen = stepOut.fenAfter;
          if (stepOut.isBossCheckmate || stepOut.isDraw) break;
        }
        const done = db.completeLuffyBossChallenge(
          user.id,
          {
            attemptId: started.attemptId,
            outcome: 'loss',
            pgn: '',
            playerColor: 'w',
          },
          clock + 4 * 60_000,
        );
        expect(done.pityIncremented).toBe(true);
        expect(done.status.validFailCount).toBe(failIdx);
        expect(done.status.remainingCooldownSec).toBe(1200); // Full 20:00 starting from match finish (`clock + 4m`), NOT 16:00!
        clock += 25 * 60_000;
      }

      // 3. Attempt #5 now starts at 1000 Elo!
      const att5 = db.startLuffyBossChallenge(user.id, clock);
      expect(att5.difficultyTier).toBe(3);
      expect(att5.gearElos).toEqual({ 1: 1000, 3: 1250, 4: 1500, 5: 1750 });

      // CRITICAL-02: Forged Scholar's Mate PGN submitted directly WITHOUT server moves MUST be rejected with 400!
      expect(() =>
        db.completeLuffyBossChallenge(
          user.id,
          {
            attemptId: att5.attemptId,
            outcome: 'win',
            pgn: SCHOLARS_MATE_7_PLY_PGN,
            playerColor: 'w',
          },
          clock + 60_000,
        ),
      ).toThrow(/máy chủ|không hợp lệ/i);
      expect(db.getVoiceUnlockForUser(user.id, 'luffy').unlocked).toBe(false);

      // Play genuine 15-move authoritative game via `playLuffyBossMove` resulting in legal Checkmate!
      let lastTurnOut: { isCheckmateByPlayer: boolean; pliesCount: number } | null = null;
      for (let i = 0; i < TIER3_AUTHORITATIVE_WIN_WHITE_UCIS.length; i += 1) {
        lastTurnOut = db.playLuffyBossMove(
          user.id,
          { attemptId: att5.attemptId, moveUci: TIER3_AUTHORITATIVE_WIN_WHITE_UCIS[i] },
          clock + (i + 1) * 1_000,
          () => 0.34,
        );
      }
      expect(lastTurnOut?.isCheckmateByPlayer).toBe(true);

      // CRITICAL-02: Submitting victory in < 8 seconds elapsed time (`clock + 3_000`) MUST be rejected!
      expect(() =>
        db.completeLuffyBossChallenge(
          user.id,
          {
            attemptId: att5.attemptId,
            outcome: 'win',
            pgn: '',
            playerColor: 'w',
          },
          clock + 3_000,
        ),
      ).toThrow(/Thời gian ván đấu bất thường/i);

      // Genuine authoritative Checkmate after >= 8s unlocks Voice Luffy + 5 Gems permanently!
      const victory = db.completeLuffyBossChallenge(
        user.id,
        {
          attemptId: att5.attemptId,
          outcome: 'win',
          pgn: '',
          playerColor: 'w',
        },
        clock + 90_000,
      );
      expect(victory.voiceUnlocked).toBe(true);
      expect(victory.voiceNewlyUnlocked).toBe(true);
      expect(victory.gemsAwarded).toBe(5);
      expect(db.getVoiceUnlockForUser(user.id, 'luffy').unlocked).toBe(true);
      expect(
        db
          .getVoiceUnlocksForUser(user.id)
          .some((u: { voiceId: string }) => u.voiceId === 'luffy'),
      ).toBe(true);

      // MEDIUM-02: Replaying `completeLuffyBossChallenge` on the already-consumed attemptId MUST throw 409!
      expect(() =>
        db.completeLuffyBossChallenge(
          user.id,
          {
            attemptId: att5.attemptId,
            outcome: 'win',
            pgn: '',
            playerColor: 'w',
          },
          clock + 91_000,
        ),
      ).toThrow(/kết thúc|không tồn tại|trước đó/i);
    } finally {
      db.close();
    }
  });
});
