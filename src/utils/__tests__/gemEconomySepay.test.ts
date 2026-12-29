import { describe, expect, it } from 'vitest';
// @ts-expect-error Node SQLite DB module used in Vitest integration tests
import { createDuckChessDatabase } from '../../../backend/duckchessDb.mjs';
// @ts-expect-error Shared ESM SePay helper
import { buildSepayTransferMemo, computeDonateGemsFromVnd, computeVoiceChestOdds, extractPublicCodeFromSepayPayload, pickRandomVoiceFromChest, verifySepayWebhookAuthHeader, VOICE_CHEST_COST_GEMS } from '../../../cloudflare/sepayHelper.mjs';
import { extractPublicCodeCandidateFromTransfer } from '../../../cloudflare/extBillingService.mjs';

const SCHOLARS_MATE_PGN = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0';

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

      // 2. Daily check-in Day 1 -> +1 Gem; duplicate same-day check-in -> +0 Gems
      const c1 = db.claimDailyGemCheckin(guestUser.id, {}, day1Ms);
      expect(c1.newlyClaimed).toBe(true);
      expect(c1.addedGems).toBe(1);
      expect(c1.status.balance).toBe(1);
      expect(c1.status.checkedInToday).toBe(true);

      const c1Dup = db.claimDailyGemCheckin(guestUser.id, {}, day1Ms + 3600_000);
      expect(c1Dup.newlyClaimed).toBe(false);
      expect(c1Dup.addedGems).toBe(0);
      expect(c1Dup.status.balance).toBe(1);

      // Consecutive Day 2 check-in -> +1 Gem, streak = 2, balance = 2
      const c2 = db.claimDailyGemCheckin(guestUser.id, {}, day2Ms);
      expect(c2.newlyClaimed).toBe(true);
      expect(c2.status.checkinStreak).toBe(2);
      expect(c2.status.balance).toBe(2);

      // 3. Upgrade Guest account to Password-protected account before Donate
      const upgraded = db.upgradeGuestToPasswordAccount(guestUser.id, {
        username: 'kythugemvip',
        newPassword: 'SecurePassword123!',
      });
      expect(upgraded.user.provider).toBe('password');
      expect(upgraded.user.hasPassword).toBe(true);
      expect(upgraded.user.username).toBe('kythugemvip');
      expect(upgraded.user.publicCode).toBe(guestUser.publicCode);

      // 4. First Boss Luffy Checkmate Victory -> awards Voice Luffy + 5 Gems (balance: 2 -> 7)
      const raid1 = db.startLuffyBossChallenge(guestUser.id, day2Ms);
      const win1 = db.completeLuffyBossChallenge(
        guestUser.id,
        {
          attemptId: raid1.attemptId,
          outcome: 'win',
          pgn: SCHOLARS_MATE_PGN,
          playerColor: 'w',
        },
        day2Ms + 60_000,
      );
      expect(win1.gemsAwarded).toBe(5);
      expect(win1.gemBalance).toBe(7);

      // Winning Boss Luffy a 2nd time after 11m cooldown -> 0 extra Gems (one-time milestone!)
      const raid2 = db.startLuffyBossChallenge(guestUser.id, day2Ms + 12 * 60_000);
      const win2 = db.completeLuffyBossChallenge(
        guestUser.id,
        {
          attemptId: raid2.attemptId,
          outcome: 'win',
          pgn: SCHOLARS_MATE_PGN,
          playerColor: 'w',
        },
        day2Ms + 13 * 60_000,
      );
      expect(win2.gemsAwarded).toBe(0);
      expect(win2.gemBalance).toBe(7);

      // 5. Full Campaign (64 tiles) -> rejects incomplete, awards +5 Gems once all 56 lessons + 8 bosses complete
      expect(() => db.claimGemMilestone(guestUser.id, 'campaign_full', {}, day2Ms)).toThrow(
        /64 ải/i,
      );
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
      const afterCampaign = db.getGemWalletStatus(guestUser.id, {}, day2Ms);
      expect(afterCampaign.milestones.campaignFull.claimed).toBe(true);
      expect(afterCampaign.balance).toBe(12); // 7 + 5 = 12 Gems

      // 6. SePay Real-time Webhooks:
      // 6a. Transfer below 10,000 VND (e.g. 5,000 VND) -> 0 Gems
      const lowTx = db.processSepayWebhook(
        {
          id: 90001,
          gateway: 'MBBank',
          transferType: 'in',
          transferAmount: 5000,
          content: buildSepayTransferMemo(guestUser.publicCode),
        },
        day2Ms,
      );
      expect(lowTx.status).toBe('below_minimum');
      expect(lowTx.gemsAwarded).toBe(0);

      // 6b. Valid 10,000 VND transfer -> +10 Gems (balance: 12 -> 22)
      const ok10k = db.processSepayWebhook(
        {
          id: 90002,
          gateway: 'MBBank',
          transferType: 'in',
          transferAmount: 10000,
          content: `MBVCB.12345.${buildSepayTransferMemo(guestUser.publicCode)}`,
        },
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
          transferType: 'in',
          transferAmount: 10000,
          content: buildSepayTransferMemo(guestUser.publicCode),
        },
        day2Ms,
      );
      expect(replay.duplicate).toBe(true);
      expect(db.getGemWalletStatus(guestUser.id, {}, day2Ms).balance).toBe(22);

      // 6d. Proportional 50,000 VND transfer (even when concatenated in description) -> +50 Gems (balance: 22 -> 72)
      const ok50k = db.processSepayWebhook(
        {
          id: 90003,
          gateway: 'Vietcombank',
          transferType: 'in',
          transferAmount: 50000,
          content: '',
          description: `NAPAS247${buildSepayTransferMemo(guestUser.publicCode)}`,
        },
        day2Ms,
      );
      expect(ok50k.gemsAwarded).toBe(50);
      expect(ok50k.balance).toBe(72);

      // 7. 10-Gem Random Voice Chest (CS2 Knockout Roulette — 0% duplicate, atomic -10 Gems deduction)
      // At this point `luffy` is already owned (from Boss win1 above), so 4 voices remain unowned!
      const oddsBefore = computeVoiceChestOdds(['luffy']);
      expect(oddsBefore.find((o: { voiceId: string }) => o.voiceId === 'luffy')?.dropChancePct).toBe(0);
      expect(pickRandomVoiceFromChest(['mahiru', 'dopamine', 'rem', 'aatrox', 'luffy'])).toBeNull();

      const seenWon = new Set<string>(['luffy']);
      for (let spinIdx = 0; spinIdx < 4; spinIdx += 1) {
        const res = db.openVoiceChest(guestUser.id, {}, day2Ms + (spinIdx + 1) * 1000, () => 0.42);
        expect(res.spentGems).toBe(VOICE_CHEST_COST_GEMS);
        expect(seenWon.has(res.wonVoiceId)).toBe(false);
        seenWon.add(res.wonVoiceId);
      }
      // All 5 voices now owned! Balance should be 72 - 4*10 = 32 Gems
      expect(seenWon.size).toBe(5);
      expect(db.getGemWalletStatus(guestUser.id, {}, day2Ms).balance).toBe(32);

      // 6th attempt when 5/5 voices are owned MUST throw 409 and preserve all 32 Gems!
      expect(() => db.openVoiceChest(guestUser.id, {}, day2Ms + 9999)).toThrow(/5\/5/);
      expect(db.getGemWalletStatus(guestUser.id, {}, day2Ms).balance).toBe(32);
    } finally {
      db.close();
    }
  });

  it('executes POST /api/db/gems/open-voice-chest end-to-end on Cloudflare Worker + D1 (deducts 10 Gems, sets HttpOnly voice cookie, blocks duplicates)', async () => {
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
      VOICE_GRANT_HMAC_SECRET: 'cf_test_voice_grant_hmac_secret_2026_32bytes',
    };
    const ctx = { waitUntil: () => {} };

    try {
      // 1. Register user on Cloudflare D1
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

      // 3. Credit 50 Gems via SePay Webhook (50,000 VND)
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
            transferType: 'in',
            transferAmount: 50000,
            content: buildSepayTransferMemo(regJson.user.publicCode),
          }),
        }),
        env,
        ctx,
      );
      expect(whRes.status).toBe(200);

      // 4. Spin 5 times on Cloudflare Worker + D1 -> unlocks all 5 distinct voices, balance 50 -> 0!
      const unlockedSet = new Set<string>();
      for (let i = 0; i < 5; i += 1) {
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
          spentGems: number;
          status: { balance: number };
        };
        expect(spinJson.ok).toBe(true);
        expect(spinJson.spentGems).toBe(10);
        expect(unlockedSet.has(spinJson.wonVoiceId)).toBe(false);
        unlockedSet.add(spinJson.wonVoiceId);
        expect(spinJson.status.balance).toBe(50 - (i + 1) * 10);
      }
      expect(unlockedSet.size).toBe(5);

      // 5. 6th spin when 5/5 owned returns 409 Conflict
      const fullSpin = await cfWorker.fetch(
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
      expect(fullSpin.status).toBe(409);
    } finally {
      securityGuard.__resetMemoryRateLimits();
      rawSqlite.close();
    }
  });
});
