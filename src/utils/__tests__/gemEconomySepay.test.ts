import { describe, expect, it } from 'vitest';
// @ts-expect-error Node SQLite DB module used in Vitest integration tests
import { createDuckChessDatabase } from '../../../backend/duckchessDb.mjs';
// @ts-expect-error Shared ESM SePay helper
import { buildSepayTransferMemo, computeDonateGemsFromVnd, computeVoiceChestOdds, extractPublicCodeFromSepayPayload, pickRandomVoiceFromChest, verifySepayWebhookAuthHeader, VOICE_CHEST_COST_GEMS, VOICE_CHEST_POOL } from '../../../cloudflare/sepayHelper.mjs';
import { maskRedeemedGiftCode } from '../../../cloudflare/mahiruPack.mjs';
import { extractPublicCodeCandidateFromTransfer } from '../../../cloudflare/extBillingService.mjs';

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

const TEST_NODE_SEPAY_ENV = {
  SEPAY_ACCOUNT_NUMBER: 'VQRQAOUQW2551',
  SEPAY_BANK_CODE: 'MBBank',
  SEPAY_ACCOUNT_HOLDER: 'HOANG ANH DUC',
  VOICE_GRANT_HMAC_SECRET: 'node_test_voice_grant_hmac_secret_2026_32bytes_ok',
};

describe('Gem Economy, Daily Check-in, Milestones & SePay Real-time Donate Webhook', () => {
  it('validates SePay transfer memo, publicCode extraction, proportional VND->Gem math, and constant-time API key auth', () => {
    expect(buildSepayTransferMemo('DC-839201')).toBe('DCGEM839201');
    expect(extractPublicCodeFromSepayPayload({ content: 'IBFT DCGEM839201 chuyen tien' })).toBe(
      'DC-839201',
    );
    expect(
      extractPublicCodeFromSepayPayload({ description: 'MBVCB.99812.DCGEM 104928.CT tu 0123' }),
    ).toBe('DC-104928');
    // Ensure Extension VIP memos (`DUCK839201` / `DC-839201`) NEVER collide with Gem webhook,
    // AND Gem memos (`DCGEM839201`) NEVER collide with Extension VIP webhook!
    expect(extractPublicCodeFromSepayPayload({ content: 'DUCK839201 mua vip extension' })).toBeNull();
    expect(extractPublicCodeFromSepayPayload({ content: 'thanh toan DC-839201 vip' })).toBeNull();
    expect(extractPublicCodeCandidateFromTransfer('IBFT DCGEM839201 chuyen tien')).toBeNull();
    expect(extractPublicCodeCandidateFromTransfer('MBVCB.12345.DCGEM 839201.CT')).toBeNull();

    expect(computeDonateGemsFromVnd(5_000)).toBe(0);
    expect(computeDonateGemsFromVnd(9_999)).toBe(0);
    expect(computeDonateGemsFromVnd(10_000)).toBe(10);
    expect(computeDonateGemsFromVnd(25_500)).toBe(25);
    expect(computeDonateGemsFromVnd(50_000)).toBe(50);

    expect(verifySepayWebhookAuthHeader('Apikey anything', '').statusCode).toBe(503);
    const realSecret = 'sepay_secret_key_duckchess_2026_secure_99';
    expect(verifySepayWebhookAuthHeader('', realSecret).statusCode).toBe(401);
    expect(verifySepayWebhookAuthHeader('Apikey wrong_secret_key_123456', realSecret).statusCode).toBe(
      401,
    );
    expect(verifySepayWebhookAuthHeader(`Apikey ${realSecret}`, realSecret).ok).toBe(true);
  });

  it('enforces 1/day check-in (+1 Gem), 1-time Boss Luffy (+5 Gems), 1-time Full Campaign (+5 Gems), Guest Upgrade, and idempotent SePay Webhooks', () => {
    const db = createDuckChessDatabase(':memory:');
    try {
      // 1. Create a Guest user
      const { user: guestUser } = db.oauthOrQuickLogin({
        provider: 'guest',
        displayName: 'Khách Test Gem',
        acceptTerms: true,
        acceptPrivacy: true,
      });
      expect(guestUser.hasPassword).toBe(false);

      const day1Ms = Date.parse('2026-12-30T03:00:00.000Z'); // 2026-12-30 10:00 UTC+7
      const day2Ms = day1Ms + 24 * 3600 * 1000;

      // HIGH-01: Unsecured Guest accounts MUST be blocked (403) from farming Gems or opening Voice Chests!
      expect(() => db.claimDailyGemCheckin(guestUser.id, TEST_NODE_SEPAY_ENV, day1Ms)).toThrow(
        /mật khẩu|Google/i,
      );

      // 2. Upgrade Guest account to Password-protected account first
      const upgraded = db.upgradeGuestToPasswordAccount(guestUser.id, {
        username: 'kythugemvip',
        newPassword: 'SecurePassword123!',
      });
      expect(upgraded.user.provider).toBe('password');
      expect(upgraded.user.hasPassword).toBe(true);
      expect(upgraded.user.username).toBe('kythugemvip');
      expect(upgraded.user.publicCode).toBe(guestUser.publicCode);

      // 3. Daily check-in Day 1 -> +1 Gem; duplicate same-day check-in -> +0 Gems
      const c1 = db.claimDailyGemCheckin(guestUser.id, TEST_NODE_SEPAY_ENV, day1Ms);
      expect(c1.newlyClaimed).toBe(true);
      expect(c1.addedGems).toBe(1);
      expect(c1.status.balance).toBe(1);
      expect(c1.status.checkedInToday).toBe(true);

      const c1Dup = db.claimDailyGemCheckin(guestUser.id, TEST_NODE_SEPAY_ENV, day1Ms + 3600_000);
      expect(c1Dup.newlyClaimed).toBe(false);
      expect(c1Dup.addedGems).toBe(0);
      expect(c1Dup.status.balance).toBe(1);

      // Consecutive Day 2 check-in -> +1 Gem, streak = 2, balance = 2
      const c2 = db.claimDailyGemCheckin(guestUser.id, TEST_NODE_SEPAY_ENV, day2Ms);
      expect(c2.newlyClaimed).toBe(true);
      expect(c2.status.checkinStreak).toBe(2);
      expect(c2.status.balance).toBe(2);

      // 4. First Boss Luffy Authoritative Checkmate Victory -> awards Voice Luffy + 5 Gems (balance: 2 -> 7)
      db.db
        .prepare(
          "INSERT INTO boss_raid_progress (user_id, boss_id, valid_fail_count, total_attempts, updated_at) VALUES (?, 'luffy', 4, 4, ?)",
        )
        .run(guestUser.id, new Date(day2Ms - 3600_000).toISOString());

      const playAuthoritativeWin = (attemptId: string, startMs: number) => {
        for (let i = 0; i < TIER3_AUTHORITATIVE_WIN_WHITE_UCIS.length; i += 1) {
          db.playLuffyBossMove(
            guestUser.id,
            { attemptId, moveUci: TIER3_AUTHORITATIVE_WIN_WHITE_UCIS[i] },
            startMs + (i + 1) * 1_000,
            () => 0.34,
          );
        }
      };

      const raid1 = db.startLuffyBossChallenge(guestUser.id, day2Ms);
      playAuthoritativeWin(raid1.attemptId, day2Ms);
      const win1 = db.completeLuffyBossChallenge(
        guestUser.id,
        {
          attemptId: raid1.attemptId,
          outcome: 'win',
          pgn: '',
          playerColor: 'w',
        },
        day2Ms + 60_000,
      );
      expect(win1.gemsAwarded).toBe(5);
      expect(win1.gemBalance).toBe(7);

      // Winning Boss Luffy a 2nd time after 20m post-finish cooldown -> 0 extra Gems (one-time milestone!)
      const raid2 = db.startLuffyBossChallenge(guestUser.id, day2Ms + 22 * 60_000);
      playAuthoritativeWin(raid2.attemptId, day2Ms + 22 * 60_000);
      const win2 = db.completeLuffyBossChallenge(
        guestUser.id,
        {
          attemptId: raid2.attemptId,
          outcome: 'win',
          pgn: '',
          playerColor: 'w',
        },
        day2Ms + 23 * 60_000,
      );
      expect(win2.gemsAwarded).toBe(0);
      expect(win2.gemBalance).toBe(7);

      // 5. Full Campaign (64 tiles) -> rejects incomplete, awards +5 Gems once all 56 lessons + 8 bosses complete
      expect(() =>
        db.claimGemMilestone(guestUser.id, 'campaign_full', TEST_NODE_SEPAY_ENV, day2Ms),
      ).toThrow(/64 ải/i);
      for (let s = 0; s <= 7; s += 1) {
        for (let l = 1; l <= 7; l += 1) {
          db.applyProgressAction(guestUser.id, {
            action: 'complete_lesson',
            lessonId: `s${s}-l${l}`,
          });
        }
        db.applyProgressAction(guestUser.id, {
          action: 'complete_boss',
          stageId: `stage-${s}`,
        });
      }
      const afterCampaign = db.getGemWalletStatus(guestUser.id, TEST_NODE_SEPAY_ENV, day2Ms);
      expect(afterCampaign.milestones.campaignFull.claimed).toBe(true);
      expect(afterCampaign.balance).toBe(12); // 7 + 5 = 12 Gems

      // 6. SePay Real-time Webhooks:
      // 6a. Transfer below 10,000 VND (e.g. 5,000 VND) -> 0 Gems
      const lowTx = db.processSepayWebhook(
        {
          id: 90001,
          gateway: 'MBBank',
          accountNumber: 'VQRQAOUQW2551',
          transferType: 'in',
          transferAmount: 5000,
          content: buildSepayTransferMemo(guestUser.publicCode),
        },
        TEST_NODE_SEPAY_ENV,
        day2Ms,
      );
      expect(lowTx.status).toBe('below_minimum');
      expect(lowTx.gemsAwarded).toBe(0);

      // 6b. Valid 10,000 VND transfer -> +10 Gems (balance: 12 -> 22)
      const ok10k = db.processSepayWebhook(
        {
          id: 90002,
          gateway: 'MBBank',
          accountNumber: 'VQRQAOUQW2551',
          transferType: 'in',
          transferAmount: 10000,
          content: `MBVCB.12345.${buildSepayTransferMemo(guestUser.publicCode)}`,
        },
        TEST_NODE_SEPAY_ENV,
        day2Ms,
      );
      expect(ok10k.status).toBe('credited');
      expect(ok10k.gemsAwarded).toBe(10);
      expect(ok10k.balance).toBe(22);

      // 6c. Replay/retry of same SePay tx id 90002 -> duplicate: true, balance stays 22!
      const replay = db.processSepayWebhook(
        {
          id: 90002,
          gateway: 'MBBank',
          accountNumber: 'VQRQAOUQW2551',
          transferType: 'in',
          transferAmount: 10000,
          content: buildSepayTransferMemo(guestUser.publicCode),
        },
        TEST_NODE_SEPAY_ENV,
        day2Ms,
      );
      expect(replay.duplicate).toBe(true);
      expect(db.getGemWalletStatus(guestUser.id, TEST_NODE_SEPAY_ENV, day2Ms).balance).toBe(22);

      // 6d. Proportional 50,000 VND transfer (even when concatenated in description) -> +50 Gems (balance: 22 -> 72)
      const ok50k = db.processSepayWebhook(
        {
          id: 90003,
          gateway: 'Vietcombank',
          subAccount: 'VQRQAOUQW2551',
          transferType: 'in',
          transferAmount: 50000,
          content: '',
          description: `NAPAS247${buildSepayTransferMemo(guestUser.publicCode)}`,
        },
        TEST_NODE_SEPAY_ENV,
        day2Ms,
      );
      expect(ok50k.gemsAwarded).toBe(50);
      expect(ok50k.balance).toBe(72);

      // 7. 10-Gem Random Voice Chest: Doraemon IN, Mahiru OUT (`['doraemon', 'dopamine', 'rem', 'aatrox', 'luffy']`)!
      expect(VOICE_CHEST_POOL.map((p: { voiceId: string }) => p.voiceId)).toEqual([
        'doraemon',
        'dopamine',
        'rem',
        'aatrox',
        'luffy',
      ]);
      const oddsBefore = computeVoiceChestOdds(['luffy']);
      const luffyOdds = oddsBefore.find((o: { voiceId: string }) => o.voiceId === 'luffy');
      expect(luffyOdds?.owned).toBe(true);
      expect(luffyOdds?.dropChancePct).toBe(12);
      expect(
        pickRandomVoiceFromChest(['doraemon', 'dopamine', 'rem', 'aatrox', 'luffy'], () => 0.95)
          ?.voiceId,
      ).toBe('luffy');

      // 7a. Spin 1: Roll unowned `doraemon` (`0.05` -> first bucket 0..24%) -> unlocks directly!
      const spin1 = db.openVoiceChest(
        guestUser.id,
        TEST_NODE_SEPAY_ENV,
        day2Ms + 1000,
        () => 0.05,
      );
      expect(spin1.spentGems).toBe(VOICE_CHEST_COST_GEMS);
      expect(spin1.wonVoiceId).toBe('doraemon');
      expect(spin1.outcomeType).toBe('unlocked');
      expect(spin1.giftCode).toBeNull();

      // 7b. Spin 2: Verified donor rolls `doraemon` AGAIN (`0.05`) -> duplicate! Mints encrypted 1-time `duckchess-doraemon-...` gift code!
      const spin2 = db.openVoiceChest(
        guestUser.id,
        TEST_NODE_SEPAY_ENV,
        day2Ms + 2000,
        () => 0.05,
      );
      expect(spin2.wonVoiceId).toBe('doraemon');
      expect(spin2.outcomeType).toBe('duplicate_code');
      expect(spin2.giftCode).toMatch(/^duckchess-doraemon-[a-z0-9]{16}$/);

      // MEDIUM-03: Verify gift_code is stored encrypted at rest (`enc:v1:...`) in SQLite!
      const rawStoredRow = db.db
        .prepare('SELECT gift_code FROM voice_chest_history WHERE id = ?')
        .get(spin2.chestHistoryId) as { gift_code: string };
      expect(rawStoredRow.gift_code).toMatch(/^enc:v1:[0-9a-f]{24}:[0-9a-f]+$/);
      expect(rawStoredRow.gift_code).not.toContain(spin2.giftCode!);

      // 7c. Spin 3: Verified donor rolls already-owned `luffy` (`0.95`) -> duplicate! Mints 1-time `duckchess-luffy-...` gift code!
      const spin3 = db.openVoiceChest(
        guestUser.id,
        TEST_NODE_SEPAY_ENV,
        day2Ms + 3000,
        () => 0.95,
      );
      expect(spin3.wonVoiceId).toBe('luffy');
      expect(spin3.outcomeType).toBe('duplicate_code');
      expect(spin3.giftCode).toMatch(/^duckchess-luffy-[a-z0-9]{16}$/);

      // Balance: 72 - 3*10 = 42 Gems, and Chest History has unredeemed codes sorted first!
      const stAfterSpins = db.getGemWalletStatus(guestUser.id, TEST_NODE_SEPAY_ENV, day2Ms + 4000);
      expect(stAfterSpins.balance).toBe(42);
      expect(stAfterSpins.chestHistory).toHaveLength(3);
      expect(stAfterSpins.chestHistory[0].outcomeType).toBe('duplicate_code');
      expect(stAfterSpins.chestHistory[0].giftCode).toBe(spin3.giftCode);
      expect(stAfterSpins.chestHistory[0].codeRedeemed).toBe(false);
      expect(stAfterSpins.chestHistory[2].outcomeType).toBe('unlocked');
    } finally {
      db.close();
    }
  });

  it('executes POST /api/db/gems/open-voice-chest on Cloudflare Worker + D1: mints duplicate gift codes, tracks chestHistory, and lets a friend redeem 1-time code via /api/voice/unlock', async () => {
    const [modName] = ['node:module'];
    const { createRequire } = (await import(modName)) as {
      createRequire: (u: string) => (id: string) => {
        DatabaseSync: new (p: string) => {
          close: () => void;
          prepare: (sql: string) => {
            get: (...args: unknown[]) => Record<string, unknown> | undefined;
            all: (...args: unknown[]) => Array<Record<string, unknown>>;
            run: (...args: unknown[]) => { changes: number };
          };
        };
      };
    };
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
    const rawSqlite = new DatabaseSync(':memory:');

    const makeD1Stmt = (sql: string, boundArgs: unknown[] = []) => ({
      bind: (...args: unknown[]) => makeD1Stmt(sql, args),
      first: async () => rawSqlite.prepare(sql).get(...boundArgs) ?? null,
      all: async () => ({ results: rawSqlite.prepare(sql).all(...boundArgs) }),
      run: async () => {
        const res = rawSqlite.prepare(sql).run(...boundArgs);
        return { success: true, meta: { changes: Number(res.changes ?? 0) } };
      },
    });
    const mockD1 = {
      prepare: (sql: string) => makeD1Stmt(sql),
      batch: async (stmts: Array<{ run: () => Promise<unknown> }>) => {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        return out;
      },
    };

    // @ts-expect-error .mjs Cloudflare Worker entrypoint tested directly in Vitest
    const cfWorkerMod = await import('../../../cloudflare/worker.mjs');
    const securityGuard = await import('../../../cloudflare/securityGuard.mjs');
    securityGuard.__resetMemoryRateLimits();

    const cfWorker = cfWorkerMod.default;
    const webhookSecret = 'sepay_test_secret_cf_chest_2026_ok';
    const env = {
      DB: mockD1,
      SEPAY_WEBHOOK_API_KEY: webhookSecret,
      SEPAY_ACCOUNT_NUMBER: 'VQRQAOUQW2551',
      VOICE_GRANT_HMAC_SECRET: 'cf_test_voice_grant_hmac_secret_2026_32bytes',
    };
    const ctx = { waitUntil: () => {} };

    try {
      // 1. Register User A on Cloudflare D1
      const regRes = await cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.77' },
          body: JSON.stringify({
            username: 'cf_chest_spinner',
            password: 'StrongPassword#2026',
            displayName: 'CF Chest Spinner',
            acceptTerms: true,
            acceptPrivacy: true,
          }),
        }),
        env,
        ctx,
      );
      expect(regRes.status).toBe(200);
      const regJson = (await regRes.json()) as {
        token: string;
        user: { id: string; publicCode: string };
      };

      // 2. Trying to open chest with 0 Gems returns HTTP 400
      const emptySpin = await cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/gems/open-voice-chest', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${regJson.token}`,
            'CF-Connecting-IP': '198.51.100.77',
          },
          body: '{}',
        }),
        env,
        ctx,
      );
      expect(emptySpin.status).toBe(400);

      // 3. Credit 80 Gems via SePay Webhook (80,000 VND -> 8 chest spins -> Pigeonhole guarantees >= 3 duplicates!)
      const whRes = await cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/sepay/webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Apikey ${webhookSecret}`,
            'CF-Connecting-IP': '198.51.100.88',
          },
          body: JSON.stringify({
            id: 777001,
            gateway: 'MBBank',
            accountNumber: 'VQRQAOUQW2551',
            transferType: 'in',
            transferAmount: 80000,
            content: buildSepayTransferMemo(regJson.user.publicCode),
          }),
        }),
        env,
        ctx,
      );
      expect(whRes.status).toBe(200);

      // 4. Spin 8 times on Cloudflare Worker + D1 -> guarantees >= 3 duplicate gift codes!
      const mintedCodes: Array<{ voiceId: string; code: string }> = [];
      for (let i = 0; i < 8; i += 1) {
        const spinRes = await cfWorker.fetch(
          new Request('https://duckchess.chesstutor.workers.dev/api/db/gems/open-voice-chest', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${regJson.token}`,
              'CF-Connecting-IP': '198.51.100.77',
            },
            body: '{}',
          }),
          env,
          ctx,
        );
        expect(spinRes.status).toBe(200);
        const setCookie = spinRes.headers.get('Set-Cookie') || '';
        expect(setCookie).toContain('HttpOnly');
        const spinJson = (await spinRes.json()) as {
          ok: boolean;
          wonVoiceId: string;
          outcomeType: 'unlocked' | 'duplicate_code';
          giftCode: string | null;
          spentGems: number;
          status: { balance: number; chestHistory: Array<{ id: number }> };
        };
        expect(spinJson.ok).toBe(true);
        expect(spinJson.spentGems).toBe(10);
        expect(spinJson.status.balance).toBe(80 - (i + 1) * 10);
        expect(spinJson.status.chestHistory).toHaveLength(i + 1);
        if (spinJson.outcomeType === 'duplicate_code') {
          expect(spinJson.giftCode).toMatch(
            new RegExp(`^duckchess-${spinJson.wonVoiceId}-[a-z0-9]{16}$`),
          );
          mintedCodes.push({ voiceId: spinJson.wonVoiceId, code: spinJson.giftCode! });
        }
      }
      expect(mintedCodes.length).toBeGreaterThanOrEqual(3);
      const giftToShare = mintedCodes[0];

      // 5. Register Friend B (from a distinct /24 IP subnet) and redeem `giftToShare.code` at POST /api/voice/unlock!
      const friendReg = await cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.41' },
          body: JSON.stringify({
            username: 'friend_receiver',
            password: 'StrongPassword#2026',
            displayName: 'Friend Receiver',
            acceptTerms: true,
            acceptPrivacy: true,
          }),
        }),
        env,
        ctx,
      );
      expect(friendReg.status).toBe(200);
      const friendJson = (await friendReg.json()) as { token: string };

      const redeemRes = await cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/voice/unlock', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://duckchess.chesstutor.workers.dev',
            Authorization: `Bearer ${friendJson.token}`,
            'CF-Connecting-IP': '203.0.113.41',
          },
          body: JSON.stringify({ code: giftToShare.code }),
        }),
        env,
        ctx,
      );
      expect(redeemRes.status).toBe(200);
      const redeemBody = (await redeemRes.json()) as { ok: boolean; voiceId: string; status: string };
      expect(redeemBody.ok).toBe(true);
      expect(redeemBody.voiceId).toBe(giftToShare.voiceId);
      expect(redeemBody.status).toBe('redeemed');

      // 6. User A checks GET /api/db/gems/status -> `giftToShare.code` is now marked `codeRedeemed: true` and masked!
      const statusRes = await cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/gems/status', {
          headers: {
            Authorization: `Bearer ${regJson.token}`,
            'CF-Connecting-IP': '198.51.100.77',
          },
        }),
        env,
        ctx,
      );
      expect(statusRes.status).toBe(200);
      const statusJson = (await statusRes.json()) as {
        status: { chestHistory: Array<{ giftCode: string | null; codeRedeemed: boolean }> };
      };
      const expectedMasked = maskRedeemedGiftCode(giftToShare.code);
      const matchedHist = statusJson.status.chestHistory.find(
        (h) => h.giftCode === expectedMasked,
      );
      expect(matchedHist?.codeRedeemed).toBe(true);

      // 7. Third User C tries to redeem the SAME 1-time gift code -> rejected with HTTP 403!
      const strangerReg = await cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.55' },
          body: JSON.stringify({
            username: 'stranger_reuser',
            password: 'StrongPassword#2026',
            displayName: 'Stranger Reuser',
            acceptTerms: true,
            acceptPrivacy: true,
          }),
        }),
        env,
        ctx,
      );
      expect(strangerReg.status).toBe(200);
      const strangerJson = (await strangerReg.json()) as { token: string };

      const reuseRes = await cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/voice/unlock', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://duckchess.chesstutor.workers.dev',
            Authorization: `Bearer ${strangerJson.token}`,
            'CF-Connecting-IP': '192.0.2.55',
          },
          body: JSON.stringify({ code: giftToShare.code }),
        }),
        env,
        ctx,
      );
      expect(reuseRes.status).toBe(403);
    } finally {
      securityGuard.__resetMemoryRateLimits();
      rawSqlite.close();
    }
  });
});
