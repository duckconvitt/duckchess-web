import { describe, expect, it } from 'vitest';
// @ts-expect-error Node SQLite DB module used in Vitest integration tests
import { createDuckChessDatabase } from '../../../backend/duckchessDb.mjs';
// @ts-expect-error Cloudflare D1 service ESM module
import { createCloudflareD1Service } from '../../../cloudflare/d1Service.mjs';
// @ts-expect-error Shared Puzzle Leaderboard helper
import { createPuzzleRunToken, getPuzzleRankRewardSpec, getVietnamLeaderboardPeriods, MONTHLY_REWARD_START_KEY, resolvePuzzleRunHmacSecret, verifyPuzzleSubmission } from '../../../cloudflare/puzzleLeaderboardHelper.mjs';
// @ts-expect-error Canonical 84-puzzle UCI solution map
import { PUZZLE_SOLUTIONS_CATALOG } from '../../../cloudflare/puzzleSolutionsCatalog.mjs';

const TEST_ENV = {
  VOICE_GRANT_HMAC_SECRET: 'puzzle_lb_test_hmac_secret_2026_32bytes_strong_ok',
};

const ALL_PUZZLE_IDS = Object.keys(PUZZLE_SOLUTIONS_CATALOG);

function buildValidSolvesSlice(count: number, offset = 0) {
  return ALL_PUZZLE_IDS.slice(offset, offset + count).map((pid) => ({
    puzzleId: pid,
    movesUci: (PUZZLE_SOLUTIONS_CATALOG[pid] as string[][]).map((stepArr) => stepArr[0]),
  }));
}

async function createInMemoryD1Binding() {
  const [modName] = ['node:module'];
  const { createRequire } = (await import(modName)) as {
    createRequire: (u: string) => (id: string) => Record<string, unknown>;
  };
  const req = createRequire(import.meta.url);
  const sqlite = req('node:sqlite') as {
    DatabaseSync: new (p: string) => {
      close: () => void;
      exec: (sql: string) => void;
      prepare: (sql: string) => {
        get: (...args: unknown[]) => Record<string, unknown> | undefined;
        all: (...args: unknown[]) => Array<Record<string, unknown>>;
        run: (...args: unknown[]) => { changes: number; lastInsertRowid?: number | bigint };
      };
    };
  };
  const rawSqlite = new sqlite.DatabaseSync(':memory:');

  const makeStmt = (sql: string, boundArgs: unknown[] = []) => ({
    sql,
    bind: (...args: unknown[]) => makeStmt(sql, args),
    first: async () => rawSqlite.prepare(sql).get(...boundArgs) ?? null,
    all: async () => ({
      results: rawSqlite.prepare(sql).all(...boundArgs),
      meta: { changes: 0 },
    }),
    run: async () => {
      if (/^\s*(?:SELECT|PRAGMA)\b/i.test(sql)) {
        return {
          success: true,
          results: rawSqlite.prepare(sql).all(...boundArgs),
          meta: { changes: 0 },
        };
      }
      const r = rawSqlite.prepare(sql).run(...boundArgs);
      return {
        success: true,
        results: [],
        meta: {
          changes: Number(r.changes ?? 0),
          last_row_id: Number(r.lastInsertRowid ?? 0),
        },
      };
    },
  });

  const d1 = {
    prepare: (sql: string) => makeStmt(sql),
    batch: async (stmts: Array<ReturnType<typeof makeStmt>>) => {
      const results = [];
      rawSqlite.exec('BEGIN IMMEDIATE');
      try {
        for (const s of stmts) {
          results.push(await s.run());
        }
        rawSqlite.exec('COMMIT');
      } catch (err) {
        rawSqlite.exec('ROLLBACK');
        throw err;
      }
      return results;
    },
    close: () => rawSqlite.close(),
  };

  return d1;
}

describe('Puzzle Leaderboard (Daily / Monthly / Total UTC+7), Anti-Cheat & Automated Gem/Voice Rewards', () => {
  it('aligns day & month boundaries strictly to Vietnam 00:00 UTC+7 and enforces December 2026 warm-up rule', () => {
    // 2026-12-30 23:59:59 ICT == 2026-12-30 16:59:59 UTC
    const beforeMidnightVn = Date.parse('2026-12-30T16:59:59.000Z');
    expect(getVietnamLeaderboardPeriods(beforeMidnightVn)).toEqual({
      dayKey: '2026-12-30',
      monthKey: '2026-12',
      totalKey: 'all',
    });

    // 2026-12-31 00:00:00 ICT == 2026-12-30 17:00:00 UTC
    const atMidnightVn = Date.parse('2026-12-30T17:00:00.000Z');
    expect(getVietnamLeaderboardPeriods(atMidnightVn)).toEqual({
      dayKey: '2026-12-31',
      monthKey: '2026-12',
      totalKey: 'all',
    });

    // 2027-01-01 00:00:00 ICT == 2026-12-31 17:00:00 UTC
    const newYearVn = Date.parse('2026-12-31T17:00:00.000Z');
    expect(getVietnamLeaderboardPeriods(newYearVn)).toEqual({
      dayKey: '2027-01-01',
      monthKey: '2027-01',
      totalKey: 'all',
    });

    expect(MONTHLY_REWARD_START_KEY).toBe('2027-01');
    expect(getPuzzleRankRewardSpec('day', '2026-12-30', 1)).toMatchObject({
      rewardKind: 'gems',
      gemAmount: 1,
      activeForPeriod: true,
    });
    expect(getPuzzleRankRewardSpec('day', '2026-12-30', 3)?.gemAmount).toBe(1);
    expect(getPuzzleRankRewardSpec('day', '2026-12-30', 4)).toBeNull();

    // December 2026 ('2026-12'): activeForPeriod MUST be false ("tháng này chưa có, bắt đầu từ tháng sau")
    expect(getPuzzleRankRewardSpec('month', '2026-12', 1)).toMatchObject({
      rewardKind: 'voice_choice',
      activeForPeriod: false,
    });
    // January 2027 ('2027-01'): activeForPeriod MUST be true!
    expect(getPuzzleRankRewardSpec('month', '2027-01', 1)).toMatchObject({
      rewardKind: 'voice_choice',
      activeForPeriod: true,
    });
    expect(getPuzzleRankRewardSpec('month', '2027-01', 2)?.gemAmount).toBe(10);
    expect(getPuzzleRankRewardSpec('month', '2027-01', 3)?.gemAmount).toBe(10);
    for (let r = 4; r <= 10; r += 1) {
      expect(getPuzzleRankRewardSpec('month', '2027-01', r)?.gemAmount).toBe(5);
    }
    expect(getPuzzleRankRewardSpec('month', '2027-01', 11)).toBeNull();
  });

  it('rejects forged tokens, wrong UCI moves, incomplete 2-step puzzles, instant curl bots, nonce replay, and guest Sybil spam', async () => {
    const db = createDuckChessDatabase(':memory:');
    const secret = resolvePuzzleRunHmacSecret(TEST_ENV);
    try {
      const { user: player } = db.registerAccount({
        username: 'tactic_ace',
        password: 'Password123!',
        displayName: 'Tactic Ace',
        acceptTerms: true,
        acceptPrivacy: true,
      });
      const { user: guest } = db.oauthOrQuickLogin({
        provider: 'guest',
        displayName: 'Guest Player',
        acceptTerms: true,
        acceptPrivacy: true,
      });

      const startMs = Date.parse('2026-12-30T10:00:00.000Z');
      const ticket = await createPuzzleRunToken({
        userId: player.id,
        mode: 'blitz_3m',
        secret,
        nowMs: startMs,
      });

      // 1. Forged signature -> 403
      await expect(
        verifyPuzzleSubmission({
          userId: player.id,
          mode: 'blitz_3m',
          runToken: `${ticket.runToken.slice(0, -4)}ffff`,
          solves: buildValidSolvesSlice(2),
          secret,
          nowMs: startMs + 5_000,
        }),
      ).rejects.toMatchObject({ statusCode: 403 });

      // 2. Wrong UCI move -> 400
      await expect(
        verifyPuzzleSubmission({
          userId: player.id,
          mode: 'blitz_3m',
          runToken: ticket.runToken,
          solves: [{ puzzleId: 'tp-fork-01', movesUci: ['a1a2'] }],
          secret,
          nowMs: startMs + 5_000,
        }),
      ).rejects.toMatchObject({ statusCode: 400 });

      // 3. Incomplete 2-step puzzle (tp-fork-06 requires 2 moves) -> 400
      await expect(
        verifyPuzzleSubmission({
          userId: player.id,
          mode: 'blitz_3m',
          runToken: ticket.runToken,
          solves: [{ puzzleId: 'tp-fork-06', movesUci: ['e8e1'] }],
          secret,
          nowMs: startMs + 5_000,
        }),
      ).rejects.toMatchObject({ statusCode: 400 });

      // 4. Instant 50ms scripted bot submitting 10 solves -> 400
      await expect(
        verifyPuzzleSubmission({
          userId: player.id,
          mode: 'blitz_3m',
          runToken: ticket.runToken,
          solves: buildValidSolvesSlice(10),
          secret,
          nowMs: startMs + 50,
        }),
      ).rejects.toMatchObject({ statusCode: 400 });

      // 5. Valid run records once, deduplicates repeated puzzleIds, and blocks nonce replay (409)
      const dupSolves = [...buildValidSolvesSlice(3), ...buildValidSolvesSlice(3)];
      const verified = await verifyPuzzleSubmission({
        userId: player.id,
        mode: 'blitz_3m',
        runToken: ticket.runToken,
        solves: dupSolves,
        secret,
        nowMs: startMs + 8_000,
      });
      expect(verified.verifiedCount).toBe(3);

      const rec1 = db.recordVerifiedPuzzleRun(player.id, verified, startMs + 8_000);
      expect(rec1.recorded).toBe(true);
      expect(() => db.recordVerifiedPuzzleRun(player.id, verified, startMs + 9_000)).toThrow();

      // 6. Unsecured guest account cannot flood public leaderboard
      const guestTicket = await createPuzzleRunToken({
        userId: guest.id,
        mode: 'blitz_3m',
        secret,
        nowMs: startMs,
      });
      const guestVerified = await verifyPuzzleSubmission({
        userId: guest.id,
        mode: 'blitz_3m',
        runToken: guestTicket.runToken,
        solves: buildValidSolvesSlice(10),
        secret,
        nowMs: startMs + 15_000,
      });
      const guestRec = db.recordVerifiedPuzzleRun(guest.id, guestVerified, startMs + 15_000);
      expect(guestRec).toMatchObject({ recorded: false, reason: 'guest_unsecured' });

      // 6b. Untimed 'themed' practice mode does NOT pollute competitive Blitz/Survival leaderboards
      const themedTicket = await createPuzzleRunToken({
        userId: player.id,
        mode: 'themed',
        secret,
        nowMs: startMs + 10_000,
      });
      const themedVer = await verifyPuzzleSubmission({
        userId: player.id,
        mode: 'themed',
        runToken: themedTicket.runToken,
        solves: buildValidSolvesSlice(1, 5),
        secret,
        nowMs: startMs + 11_000,
      });
      const themedRec = db.recordVerifiedPuzzleRun(player.id, themedVer, startMs + 11_000);
      expect(themedRec).toMatchObject({ recorded: false, reason: 'practice_only' });

      // 7. Public leaderboard response defaults to 'blitz_3m' and NEVER exposes internal `users.id`
      const lb = db.getPuzzleLeaderboard(
        { period: 'day', metric: 'solved', viewerUserId: player.id },
        startMs + 16_000,
      );
      expect(lb.metric).toBe('blitz_3m');
      expect(lb.entries).toHaveLength(1);
      expect(lb.entries[0].publicCode).toMatch(/^DC-\d{6}$/);
      expect('id' in lb.entries[0]).toBe(false);
      expect('userId' in lb.entries[0]).toBe(false);
    } finally {
      db.close();
    }
  });

  it('settles Daily Top 1-3 (+1 Gem), skips Dec 2026 Monthly payout, and settles Jan 2027 Top 1 Voice Choice + Top 2-3 (+10 Gems) + Top 4-10 (+5 Gems) identically on Node & Cloudflare D1', async () => {
    const nodeDb = createDuckChessDatabase(':memory:');
    const d1Binding = await createInMemoryD1Binding();
    const cfDb = createCloudflareD1Service(d1Binding);
    const secret = resolvePuzzleRunHmacSecret(TEST_ENV);

    try {
      const nodePlayers: Array<{ id: string; username: string }> = [];
      const cfPlayers: Array<{ id: string; username: string }> = [];

      for (let i = 1; i <= 11; i += 1) {
        const uname = `kythu_rank_${String(i).padStart(2, '0')}`;
        const nRes = nodeDb.registerAccount({
          username: uname,
          password: 'Password123!',
          displayName: `Kỳ Thủ ${i}`,
          acceptTerms: true,
          acceptPrivacy: true,
        });
        nodePlayers.push(nRes.user);

        const cRes = await cfDb.registerAccount({
          username: uname,
          password: 'Password123!',
          displayName: `Kỳ Thủ ${i}`,
          acceptTerms: true,
          acceptPrivacy: true,
        });
        cfPlayers.push(cRes.user);
      }

      // --- PHASE A: 2026-12-31 (December 2026 in Vietnam UTC+7) ---
      // Top 4 players play on 2026-12-31 15:00 VN (`2026-12-31T08:00:00Z`)
      const dec31PlayMs = Date.parse('2026-12-31T08:00:00.000Z');
      for (let idx = 0; idx < 4; idx += 1) {
        const solveCnt = 10 - idx * 2; // Ranks #1..#4: 10, 8, 6, 4 solves
        const nTok = await createPuzzleRunToken({
          userId: nodePlayers[idx].id,
          mode: 'blitz_3m',
          secret,
          nowMs: dec31PlayMs,
        });
        const nVer = await verifyPuzzleSubmission({
          userId: nodePlayers[idx].id,
          mode: 'blitz_3m',
          runToken: nTok.runToken,
          solves: buildValidSolvesSlice(solveCnt),
          secret,
          nowMs: dec31PlayMs + 20_000 + idx * 100,
        });
        nodeDb.recordVerifiedPuzzleRun(nodePlayers[idx].id, nVer, dec31PlayMs + 20_000 + idx * 100);

        const cTok = await createPuzzleRunToken({
          userId: cfPlayers[idx].id,
          mode: 'blitz_3m',
          secret,
          nowMs: dec31PlayMs,
        });
        const cVer = await verifyPuzzleSubmission({
          userId: cfPlayers[idx].id,
          mode: 'blitz_3m',
          runToken: cTok.runToken,
          solves: buildValidSolvesSlice(solveCnt),
          secret,
          nowMs: dec31PlayMs + 20_000 + idx * 100,
        });
        await cfDb.recordVerifiedPuzzleRun(cfPlayers[idx].id, cVer, dec31PlayMs + 20_000 + idx * 100);
      }

      // Check December 2026 monthly board shows `monthlyRewardActive === false`
      const decMonthLb = await cfDb.getPuzzleLeaderboard(
        { period: 'month', metric: 'blitz_3m', viewerUserId: cfPlayers[0].id },
        dec31PlayMs + 30_000,
      );
      expect(decMonthLb.periodKey).toBe('2026-12');
      expect(decMonthLb.monthlyRewardActive).toBe(false);

      // Advance clock to 2027-01-01 01:00 VN (`2026-12-31T18:00:00Z`):
      // - Daily Top 1, 2, 3 of `2026-12-31` (`blitz_3m`) MUST each get +1 Gem (Rank #4 gets 0 Gems)!
      // - Monthly `2026-12` MUST NOT pay out any monthly Voice or monthly Gems!
      const jan01MorningMs = Date.parse('2026-12-31T18:00:00.000Z');
      const janDayLbCf = await cfDb.getPuzzleLeaderboard(
        { period: 'day', metric: 'blitz_3m', viewerUserId: cfPlayers[0].id },
        jan01MorningMs,
      );
      const janDayLbNode = nodeDb.getPuzzleLeaderboard(
        { period: 'day', metric: 'blitz_3m', viewerUserId: nodePlayers[0].id },
        jan01MorningMs,
      );
      expect(janDayLbCf.todayDateVn).toBe('2027-01-01');
      // No monthly voice choice granted for December 2026!
      expect(janDayLbCf.pendingVoiceRewards).toHaveLength(0);
      expect(janDayLbNode.pendingVoiceRewards).toHaveLength(0);

      for (let idx = 0; idx < 4; idx += 1) {
        const expectedDailyGems = idx < 3 ? 1 : 0; // Top 1, 2, 3 get +1 Gem; Top 4 gets 0
        const wCf = await cfDb.getGemWalletStatus(cfPlayers[idx].id, TEST_ENV, jan01MorningMs);
        const wNode = nodeDb.getGemWalletStatus(nodePlayers[idx].id, TEST_ENV, jan01MorningMs);
        expect(wCf.balance).toBe(expectedDailyGems);
        expect(wNode.balance).toBe(expectedDailyGems);
      }

      // --- PHASE B: January 2027 ('2027-01') Full 11-Player Championship ---
      const jan15PlayMs = Date.parse('2027-01-15T08:00:00.000Z');
      for (let idx = 0; idx < 11; idx += 1) {
        const solveCnt = 25 - idx * 2; // Ranks #1..#11: 25, 23, 21, 19, 17, 15, 13, 11, 9, 7, 5
        const nTok = await createPuzzleRunToken({
          userId: nodePlayers[idx].id,
          mode: 'survival_3',
          secret,
          nowMs: jan15PlayMs,
        });
        const nVer = await verifyPuzzleSubmission({
          userId: nodePlayers[idx].id,
          mode: 'survival_3',
          runToken: nTok.runToken,
          solves: buildValidSolvesSlice(solveCnt),
          secret,
          nowMs: jan15PlayMs + 30_000 + idx * 100,
        });
        nodeDb.recordVerifiedPuzzleRun(nodePlayers[idx].id, nVer, jan15PlayMs + 30_000 + idx * 100);

        const cTok = await createPuzzleRunToken({
          userId: cfPlayers[idx].id,
          mode: 'survival_3',
          secret,
          nowMs: jan15PlayMs,
        });
        const cVer = await verifyPuzzleSubmission({
          userId: cfPlayers[idx].id,
          mode: 'survival_3',
          runToken: cTok.runToken,
          solves: buildValidSolvesSlice(solveCnt),
          secret,
          nowMs: jan15PlayMs + 30_000 + idx * 100,
        });
        await cfDb.recordVerifiedPuzzleRun(cfPlayers[idx].id, cVer, jan15PlayMs + 30_000 + idx * 100);
      }

      // Advance clock to February 1, 2027 00:10 VN (`2027-01-31T17:10:00Z`)!
      // Both `day: 2027-01-15` (`survival_3`, +1 Gem for Top 1-3) AND `month: 2027-01` (`survival_3`) settle automatically!
      const feb01Ms = Date.parse('2027-01-31T17:10:00.000Z');
      const febLbCf = await cfDb.getPuzzleLeaderboard(
        { period: 'month', metric: 'survival_3', viewerUserId: cfPlayers[0].id },
        feb01Ms,
      );
      const febLbNode = nodeDb.getPuzzleLeaderboard(
        { period: 'month', metric: 'survival_3', viewerUserId: nodePlayers[0].id },
        feb01Ms,
      );

      // Re-run settlement 3 times to verify strict idempotency (never double-credits!)
      await cfDb.settleCompletedPuzzlePeriods(feb01Ms + 1000);
      nodeDb.settleCompletedPuzzlePeriods(feb01Ms + 1000);

      // Verify Top 1 received `pendingVoiceRewards` for `2027-01` and can choose ANY voice (e.g. 'rem')!
      expect(febLbCf.pendingVoiceRewards).toHaveLength(1);
      expect(febLbCf.pendingVoiceRewards[0].periodKey).toBe('2027-01');
      expect(febLbNode.pendingVoiceRewards).toHaveLength(1);

      const claimCf = await cfDb.claimPuzzleTop1VoiceReward(
        cfPlayers[0].id,
        { grantId: febLbCf.pendingVoiceRewards[0].id, voiceId: 'rem' },
        TEST_ENV,
        feb01Ms + 2000,
      );
      const claimNode = nodeDb.claimPuzzleTop1VoiceReward(
        nodePlayers[0].id,
        { grantId: febLbNode.pendingVoiceRewards[0].id, voiceId: 'rem' },
        TEST_ENV,
        feb01Ms + 2000,
      );
      expect(claimCf).toMatchObject({
        outcomeType: 'unlocked',
        voiceId: 'rem',
      });
      expect(claimCf.unlockedVoices).toContain('rem');
      expect(claimNode.unlockedVoices).toContain('rem');

      // Attempting to claim the same Monthly Top 1 grant again MUST fail with 409!
      await expect(
        cfDb.claimPuzzleTop1VoiceReward(
          cfPlayers[0].id,
          { grantId: febLbCf.pendingVoiceRewards[0].id, voiceId: 'aatrox' },
          TEST_ENV,
          feb01Ms + 3000,
        ),
      ).rejects.toMatchObject({ statusCode: 409 });

      // Verify exact total Gem balances across all 11 players:
      // - Player 0 (Rank #1): +1 (Dec 31 day) + 1 (Jan 15 day) + 0 (Jan month Top 1 gets Voice) = 2 Gems
      // - Player 1 (Rank #2): +1 (Dec 31 day) + 1 (Jan 15 day) + 10 (Jan month Top 2) = 12 Gems
      // - Player 2 (Rank #3): +1 (Dec 31 day) + 1 (Jan 15 day) + 10 (Jan month Top 3) = 12 Gems
      // - Players 3..9 (Ranks #4..#10): 0 daily + 5 (Jan month Top 4-10) = 5 Gems each!
      // - Player 10 (Rank #11): 0 daily + 0 monthly = 0 Gems!
      const expectedTotals = [2, 12, 12, 5, 5, 5, 5, 5, 5, 5, 0];
      for (let idx = 0; idx < 11; idx += 1) {
        const wCf = await cfDb.getGemWalletStatus(cfPlayers[idx].id, TEST_ENV, feb01Ms + 5000);
        const wNode = nodeDb.getGemWalletStatus(nodePlayers[idx].id, TEST_ENV, feb01Ms + 5000);
        expect(wCf.balance).toBe(expectedTotals[idx]);
        expect(wNode.balance).toBe(expectedTotals[idx]);
      }

      // Total ('all') leaderboard on 'survival_3' ranks all 11 survival players cleanly!
      const totalLbCf = await cfDb.getPuzzleLeaderboard(
        { period: 'total', metric: 'survival_3', viewerUserId: cfPlayers[10].id, limit: 5 },
        feb01Ms + 5000,
      );
      expect(totalLbCf.totalParticipants).toBe(11);
      expect(totalLbCf.entries).toHaveLength(5);
      expect(totalLbCf.entries[0].bestSurvival).toBe(25);
      // Viewer (`cfPlayers[10]`, Rank #11) is outside Top 5 limit, so `myEntry` computes exact rank #11!
      expect(totalLbCf.myEntry?.rank).toBe(11);
      expect(totalLbCf.myEntry?.bestSurvival).toBe(5);
    } finally {
      nodeDb.close();
      d1Binding.close();
    }
  }, 20_000);
});
