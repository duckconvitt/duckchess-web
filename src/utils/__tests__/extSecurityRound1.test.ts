import { beforeEach, describe, expect, it } from 'vitest';

async function createIsolatedExtWorkerHarness(extraEnv: Record<string, unknown> = {}) {
  const [modName] = ['node:module'];
  const { createRequire } = (await import(modName)) as {
    createRequire: (u: string) => (id: string) => {
      DatabaseSync: new (p: string) => {
        close: () => void;
        exec: (sql: string) => void;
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

  let failSecondStmtInNextSepayBatch = false;
  let batchCallCount = 0;

  const makeD1Stmt = (sql: string, boundArgs: unknown[] = []) => ({
    sql,
    boundArgs,
    bind: (...args: unknown[]) => makeD1Stmt(sql, args),
    first: async () => rawSqlite.prepare(sql).get(...boundArgs) ?? null,
    all: async () => ({ results: rawSqlite.prepare(sql).all(...boundArgs) }),
    run: async () => {
      // In D1, batch([SELECT ...]) returns `{ results: [...] }`
      if (/^\s*SELECT\b/i.test(sql)) {
        return { success: true, results: rawSqlite.prepare(sql).all(...boundArgs), meta: { changes: 0 } };
      }
      const res = rawSqlite.prepare(sql).run(...boundArgs);
      return { success: true, meta: { changes: Number(res.changes ?? 0) } };
    },
  });

  const mockD1 = {
    prepare: (sql: string) => makeD1Stmt(sql),
    batch: async (stmts: Array<{ sql: string; run: () => Promise<unknown> }>) => {
      batchCallCount += 1;
      const isSepayCreditBatch =
        stmts.length === 2 &&
        /INSERT INTO sepay_transactions/i.test(stmts[0]?.sql || '') &&
        /INSERT INTO vip_subscriptions/i.test(stmts[1]?.sql || '');

      rawSqlite.exec('SAVEPOINT d1_batch_sp');
      try {
        const out = [];
        for (let i = 0; i < stmts.length; i += 1) {
          if (isSepayCreditBatch && failSecondStmtInNextSepayBatch && i === 1) {
            failSecondStmtInNextSepayBatch = false;
            throw new Error('D1_ERROR: simulated transient write failure on vip_subscriptions');
          }
          out.push(await stmts[i].run());
        }
        rawSqlite.exec('RELEASE SAVEPOINT d1_batch_sp');
        return out;
      } catch (err) {
        rawSqlite.exec('ROLLBACK TO SAVEPOINT d1_batch_sp');
        rawSqlite.exec('RELEASE SAVEPOINT d1_batch_sp');
        throw err;
      }
    },
  };

  // @ts-expect-error .mjs Cloudflare Worker entrypoint tested directly in Vitest
  const cfWorkerMod = await import('../../../cloudflare/worker.mjs');
  const securityGuard = await import('../../../cloudflare/securityGuard.mjs');
  securityGuard.__setRateLimitBypassForTests(false);
  securityGuard.__resetMemoryRateLimits();

  const cfWorker = cfWorkerMod.default;
  const env = {
    DB: mockD1,
    SEPAY_WEBHOOK_SECRET: 'sepay_unit_test_secret_2026_strong',
    VIETQR_BANK_ID: 'MB',
    VIETQR_ACCOUNT_NO: '0987654321',
    VIETQR_ACCOUNT_NAME: 'HOANG ANH DUC',
    GOOGLE_CLIENT_ID: 'test-client-id.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'GOCSPX-test_google_client_secret_strong_1234',
    OAUTH_STATE_HMAC_SECRET: 'oauth_state_dedicated_hmac_secret_2026_64chars_ok',
    ...extraEnv,
  };
  const ctx = { waitUntil: () => {} };

  return {
    rawSqlite,
    mockD1,
    cfWorker,
    env,
    ctx,
    getBatchCallCount: () => batchCallCount,
    armSepayBatchFailureOnce: () => {
      failSecondStmtInNextSepayBatch = true;
    },
    close: () => {
      securityGuard.__resetMemoryRateLimits();
      rawSqlite.close();
    },
  };
}

describe('Round-1 Backend & Infrastructure Security Remediation Suite ([CRITICAL-01], [HIGH-01..02], [MEDIUM-01..04])', () => {
  beforeEach(async () => {
    const securityGuard = await import('../../../cloudflare/securityGuard.mjs');
    securityGuard.__setRateLimitBypassForTests(false);
    securityGuard.__resetMemoryRateLimits();
    const gform = await import('../../../cloudflare/googleFormRewardSync.mjs');
    gform.resetGoogleFormSyncThrottleForTests();
  });

  it('1. [CRITICAL-01] enforces PKCE handoff challenge, blocks GET /poll (405), strips foreign Referer fixation, rejects wrong verifier, atomically single-consumes, and rate-limits login per account', async () => {
    const h = await createIsolatedExtWorkerHarness();
    const { sha256Hex } = await import('../../../cloudflare/extBillingService.mjs');
    try {
      const pollVerifier = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
      const handoffChallenge = await sha256Hex(pollVerifier);

      // 1A. Anti-Fixation: Foreign Referer (Discord / Messenger / TikTok) MUST strip handoff challenge to ""
      const discordClickRes = await h.cfWorker.fetch(
        new Request(
          `https://duckchess.chesstutor.workers.dev/ext-auth?handoff=${handoffChallenge}&origin=https://www.chess.com`,
          {
            method: 'GET',
            headers: {
              Referer: 'https://discord.com/channels/123/456',
              'CF-Connecting-IP': '198.51.100.11',
            },
          },
        ),
        h.env,
        h.ctx,
      );
      expect(discordClickRes.status).toBe(200);
      const discordHtml = await discordClickRes.text();
      expect(discordHtml).toContain('data-handoff=""');
      expect(discordHtml).not.toContain(handoffChallenge);

      // Also verify `/api/ext/auth/google/start` strips handoff inside signed OAuth state on foreign Referer
      const tiktokGoogleStart = await h.cfWorker.fetch(
        new Request(
          `https://duckchess.chesstutor.workers.dev/api/ext/auth/google/start?handoff=${handoffChallenge}`,
          {
            method: 'GET',
            headers: {
              Referer: 'https://www.tiktok.com/@attacker/video/1',
              'CF-Connecting-IP': '198.51.100.11',
            },
          },
        ),
        h.env,
        h.ctx,
      );
      expect(tiktokGoogleStart.status).toBe(302);
      const locUrl = new URL(tiktokGoogleStart.headers.get('location') || '');
      const [stateB64] = (locUrl.searchParams.get('state') || '').split('.');
      const decodedState = JSON.parse(atob(stateB64.replace(/-/g, '+').replace(/_/g, '/')));
      expect(decodedState.h).toBe('');

      // Legitimate Referer (`https://www.chess.com/`) preserves the 64-hex challenge
      const legitPopupRes = await h.cfWorker.fetch(
        new Request(
          `https://duckchess.chesstutor.workers.dev/api/ext/auth/popup?handoff=${handoffChallenge}&origin=https://www.chess.com`,
          {
            method: 'GET',
            headers: {
              Referer: 'https://www.chess.com/play/online',
              'CF-Connecting-IP': '198.51.100.12',
            },
          },
        ),
        h.env,
        h.ctx,
      );
      expect(await legitPopupRes.text()).toContain(`data-handoff="${handoffChallenge}"`);

      // 1B. Register account via popup attaching `handoffId: handoffChallenge`
      const regRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/auth/account/register', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-DuckChess-Client': 'ext-popup-v26',
            'CF-Connecting-IP': '198.51.100.12',
          },
          body: JSON.stringify({
            username: 'pkce_hero',
            password: 'StrongPassword#2026',
            displayName: 'PKCE Hero',
            acceptTerms: true,
            acceptPrivacy: true,
            handoffId: handoffChallenge,
          }),
        }),
        h.env,
        h.ctx,
      );
      expect(regRes.status).toBe(200);

      // 1C. GET /api/ext/auth/poll MUST be rejected with 405 Method Not Allowed
      const getPollRes = await h.cfWorker.fetch(
        new Request(
          `https://duckchess.chesstutor.workers.dev/api/ext/auth/poll?handoff=${handoffChallenge}`,
          { method: 'GET', headers: { 'CF-Connecting-IP': '198.51.100.12' } },
        ),
        h.env,
        h.ctx,
      );
      expect(getPollRes.status).toBe(405);

      // 1D. Attacker who only knows `handoffChallenge` (from URL) and submits it as `pollVerifier` gets `ready: false`
      const wrongVerifierRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/auth/poll', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '203.0.113.99',
          },
          body: JSON.stringify({ pollVerifier: handoffChallenge }),
        }),
        h.env,
        h.ctx,
      );
      expect(wrongVerifierRes.status).toBe(200);
      const wrongBody = (await wrongVerifierRes.json()) as { ok: boolean; ready: boolean; token?: string };
      expect(wrongBody).toEqual({ ok: true, ready: false });

      // 1E. Legitimate client submitting `pollVerifier` consumes atomically ONCE; immediate replay returns `ready: false`
      const makeValidPoll = () =>
        h.cfWorker.fetch(
          new Request('https://duckchess.chesstutor.workers.dev/api/ext/auth/poll', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'CF-Connecting-IP': '198.51.100.12',
            },
            body: JSON.stringify({ pollVerifier }),
          }),
          h.env,
          h.ctx,
        );

      const [pollA, pollB] = await Promise.all([makeValidPoll(), makeValidPoll()]);
      const [bodyA, bodyB] = (await Promise.all([pollA.json(), pollB.json()])) as Array<{
        ok: boolean;
        ready: boolean;
        token?: string;
      }>;
      const readyResults = [bodyA, bodyB].filter((r) => r.ready === true);
      const emptyResults = [bodyA, bodyB].filter((r) => r.ready === false);
      expect(readyResults).toHaveLength(1);
      expect(emptyResults).toHaveLength(1);
      expect(readyResults[0].token).toMatch(/^[0-9a-f]{64}$/);

      // 1F. Per-account brute-force shield on POST /api/ext/auth/account/login across rotating IPs
      let hit429 = false;
      for (let attempt = 1; attempt <= 8; attempt += 1) {
        const loginAttempt = await h.cfWorker.fetch(
          new Request('https://duckchess.chesstutor.workers.dev/api/ext/auth/account/login', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-DuckChess-Client': 'ext-popup-v26',
              'CF-Connecting-IP': `203.0.113.${40 + attempt}`,
            },
            body: JSON.stringify({
              identifier: 'pkce_hero',
              password: `WrongPassword_${attempt}`,
            }),
          }),
          h.env,
          h.ctx,
        );
        if (loginAttempt.status === 429) {
          hit429 = true;
          break;
        }
      }
      expect(hit429).toBe(true);
    } finally {
      h.close();
    }
  });

  it('2. [HIGH-01] enforces SePay VIETQR_ACCOUNT_NO match, leading \\bDUCK boundary, namespaced sepayId, unmatched_user retry, and atomic d1.batch rollback', async () => {
    const h = await createIsolatedExtWorkerHarness();
    const { extractPublicCodeCandidateFromTransfer } = await import(
      '../../../cloudflare/extBillingService.mjs'
    );
    try {
      // 2A. Leading word-boundary regex prevents false match on embedded bank reference strings
      expect(extractPublicCodeCandidateFromTransfer('FT2699ADUCK100001')).toBeNull();
      expect(extractPublicCodeCandidateFromTransfer('XYZDC100001')).toBeNull();
      expect(extractPublicCodeCandidateFromTransfer('MBVCB.9182.DUCK100001.CT')).toEqual({
        digits: '100001',
        dashedCode: 'DC-100001',
      });

      const regRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/auth/account/register', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-DuckChess-Client': 'ext-popup-v26',
            'CF-Connecting-IP': '198.51.100.30',
          },
          body: JSON.stringify({
            username: 'vip_buyer',
            password: 'StrongPassword#2026',
            displayName: 'VIP Buyer',
            acceptTerms: true,
            acceptPrivacy: true,
          }),
        }),
        h.env,
        h.ctx,
      );
      const regJson = (await regRes.json()) as {
        token: string;
        user: { id: string; publicCode: string };
      };
      const transferMemo = `CHUYEN KHOAN ${regJson.user.publicCode.replace('-', '')}`;

      const postSepay = (payload: Record<string, unknown>) =>
        h.cfWorker.fetch(
          new Request('https://duckchess.chesstutor.workers.dev/api/ext/webhook/sepay', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Apikey ${h.env.SEPAY_WEBHOOK_SECRET}`,
              'CF-Connecting-IP': '198.51.100.31',
            },
            body: JSON.stringify(payload),
          }),
          h.env,
          h.ctx,
        );

      // 2B. Beneficiary account mismatch MUST be ignored (no VIP granted)
      const mismatchRes = await postSepay({
        id: '7001',
        accountNumber: '1111222233',
        transferType: 'in',
        transferAmount: 20000,
        content: transferMemo,
      });
      expect(mismatchRes.status).toBe(200);
      expect(await mismatchRes.json()).toEqual({
        ok: true,
        granted: false,
        reason: 'account_mismatch',
      });

      // Missing both `id` and `referenceCode` -> 400
      const missingIdRes = await postSepay({
        accountNumber: '0987654321',
        transferType: 'in',
        transferAmount: 20000,
        content: transferMemo,
      });
      expect(missingIdRes.status).toBe(400);

      // 2C. First attempt arrives as `unmatched_user` -> subsequent retry with same `id` MUST re-process and credit!
      const unmatchedRes = await postSepay({
        id: '7002',
        accountNumber: '0987-654-321',
        transferType: 'in',
        transferAmount: 20000,
        content: 'CHUYEN TIEN KHONG CO MA',
      });
      expect(await unmatchedRes.json()).toEqual({
        ok: true,
        granted: false,
        reason: 'unmatched_user',
      });

      const retriedUnmatchedRes = await postSepay({
        id: '7002',
        subAccount: '0987654321',
        transferType: 'in',
        transferAmount: 20000,
        content: transferMemo,
      });
      const retriedJson = (await retriedUnmatchedRes.json()) as {
        ok: boolean;
        granted?: boolean;
        daysGranted?: number;
      };
      expect(retriedJson.ok).toBe(true);
      expect(retriedJson.granted).toBe(true);
      expect(retriedJson.daysGranted).toBe(30);

      // Duplicate delivery after `credited` MUST return `duplicate: true` without double-crediting
      const dupRes = await postSepay({
        id: '7002',
        accountNumber: '0987654321',
        transferType: 'in',
        transferAmount: 20000,
        content: transferMemo,
      });
      const dupJson = (await dupRes.json()) as { ok: boolean; duplicate: boolean; status: string };
      expect(dupJson.duplicate).toBe(true);
      expect(dupJson.status).toBe('credited');

      // 2D. Namespaced `sepayId`: `referenceCode: "7002"` with no `id` uses `ref:MB:7002`, distinct from `id:7002`!
      // Also test atomic `d1.batch` rollback when statement 2 (`vip_subscriptions`) fails transiently!
      h.armSepayBatchFailureOnce();
      const failedBatchRes = await postSepay({
        referenceCode: '7002',
        gateway: 'MB',
        accountNumber: '0987654321',
        transferType: 'in',
        transferAmount: 20000,
        content: transferMemo,
      });
      expect(failedBatchRes.status).toBe(500);

      // Because `d1.batch` rolled back atomically, `ref:MB:7002` was NOT stranded as `credited`, so SePay retry succeeds!
      const retryAfterFailureRes = await postSepay({
        referenceCode: '7002',
        gateway: 'MB',
        accountNumber: '0987654321',
        transferType: 'in',
        transferAmount: 20000,
        content: transferMemo,
      });
      const retryAfterFailureJson = (await retryAfterFailureRes.json()) as {
        ok: boolean;
        granted: boolean;
        daysGranted: number;
      };
      expect(retryAfterFailureJson.granted).toBe(true);
      expect(retryAfterFailureJson.daysGranted).toBe(30);

      const totalPaidRow = h.rawSqlite
        .prepare('SELECT total_paid_vnd FROM vip_subscriptions WHERE user_id = ?')
        .get(regJson.user.id) as { total_paid_vnd: number };
      expect(totalPaidRow.total_paid_vnd).toBe(40000);
    } finally {
      h.close();
    }
  });

  it('3. [HIGH-02] blocks guest/quick accounts (403), caps pre-ply-4 previewOnly at 18/day, enforces 45m TTL & monotonic ply (409 STALE_GAME_HASH), and purges old D1 rows in cron', async () => {
    const h = await createIsolatedExtWorkerHarness();
    const { consumeDailyGameForUser, MAX_DAILY_PREVIEW_HITS } = await import(
      '../../../cloudflare/extBillingService.mjs'
    );
    // @ts-expect-error .mjs module
    const { createCloudflareD1Service } = await import('../../../cloudflare/d1Service.mjs');
    try {
      // 3A. Ephemeral `quick` account MUST be rejected with 403 on Extension endpoints
      const quickRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/auth/oauth', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '198.51.100.41',
          },
          body: JSON.stringify({
            provider: 'quick',
            displayName: 'Guest Quick',
            acceptTerms: true,
            acceptPrivacy: true,
          }),
        }),
        h.env,
        h.ctx,
      );
      const quickJson = (await quickRes.json()) as { token: string };
      const quickQuotaRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/quota/status', {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${quickJson.token}`,
            'CF-Connecting-IP': '198.51.100.41',
          },
        }),
        h.env,
        h.ctx,
      );
      expect(quickQuotaRes.status).toBe(403);

      // Register a verified password user
      const regRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/auth/account/register', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-DuckChess-Client': 'ext-popup-v26',
            'CF-Connecting-IP': '198.51.100.42',
          },
          body: JSON.stringify({
            username: 'quota_player',
            password: 'StrongPassword#2026',
            displayName: 'Quota Player',
            acceptTerms: true,
            acceptPrivacy: true,
          }),
        }),
        h.env,
        h.ctx,
      );
      const { token, user } = (await regRes.json()) as {
        token: string;
        user: { id: string; username: string; displayName: string; publicCode: string; provider: string };
      };

      // 3B. Pre-ply-4 `previewOnly` cap: first 18 hits allowed, 19th hit blocked with PREVIEW_LIMIT_REACHED
      const baseNow = Date.UTC(2026, 11, 28, 10, 0, 0);
      for (let i = 1; i <= MAX_DAILY_PREVIEW_HITS; i += 1) {
        const pRes = await consumeDailyGameForUser(
          h.mockD1,
          user,
          { gameHash: `preview_game_${1000 + i}`, site: 'chesscom', ply: 2 },
          h.env,
          baseNow + i * 100,
        );
        expect(pRes.allowed).toBe(true);
        expect(pRes.previewOnly).toBe(true);
      }
      const blockedPreview = await consumeDailyGameForUser(
        h.mockD1,
        user,
        { gameHash: 'preview_game_overflow_19', site: 'chesscom', ply: 2 },
        h.env,
        baseNow + 5000,
      );
      expect(blockedPreview.allowed).toBe(false);
      expect(blockedPreview.code).toBe('PREVIEW_LIMIT_REACHED');

      // 3C. Consume game 1 at ply=4, progress to ply=14, then reject ply regression (ply=6 -> 409) & >45m TTL (409)
      const consume1 = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/quota/consume', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'CF-Connecting-IP': '198.51.100.42',
          },
          body: JSON.stringify({ gameHash: 'live_game_hash_0001', site: 'chesscom', ply: 4 }),
        }),
        h.env,
        h.ctx,
      );
      expect(consume1.status).toBe(200);
      expect(((await consume1.json()) as { consumedNow: boolean }).consumedNow).toBe(true);

      const progressPly14 = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/quota/consume', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'CF-Connecting-IP': '198.51.100.42',
          },
          body: JSON.stringify({ gameHash: 'live_game_hash_0001', site: 'chesscom', ply: 14 }),
        }),
        h.env,
        h.ctx,
      );
      expect(progressPly14.status).toBe(200);
      expect(((await progressPly14.json()) as { alreadyCounted: boolean }).alreadyCounted).toBe(true);

      // Regression from last_ply=14 back to ply=6 on same gameHash MUST return HTTP 409 STALE_GAME_HASH
      const regressedPlyRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/quota/consume', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'CF-Connecting-IP': '198.51.100.42',
          },
          body: JSON.stringify({ gameHash: 'live_game_hash_0001', site: 'chesscom', ply: 6 }),
        }),
        h.env,
        h.ctx,
      );
      expect(regressedPlyRes.status).toBe(409);
      expect(await regressedPlyRes.json()).toMatchObject({
        ok: false,
        code: 'STALE_GAME_HASH',
      });

      // TTL expiration (> 45 minutes) on a separate gameHash MUST also return 409 STALE_GAME_HASH
      await consumeDailyGameForUser(
        h.mockD1,
        user,
        { gameHash: 'ttl_game_hash_0002', site: 'lichess', ply: 6 },
        h.env,
        baseNow,
      );
      const expiredReuse = await consumeDailyGameForUser(
        h.mockD1,
        user,
        { gameHash: 'ttl_game_hash_0002', site: 'lichess', ply: 8 },
        h.env,
        baseNow + 46 * 60_000,
      );
      expect(expiredReuse.ok).toBe(false);
      expect(expiredReuse.httpStatus).toBe(409);
      expect(expiredReuse.code).toBe('STALE_GAME_HASH');

      // 3D. Cron D1 cleanup purges >7-day `ext_daily_games` / `ext_daily_previews` and expired `ext_auth_handoffs`
      const eightDaysAgo = baseNow - 8 * 86_400_000;
      h.rawSqlite
        .prepare(
          `INSERT INTO ext_daily_games (user_id, date_vn, game_hash, site, ply_at_consume, last_ply, created_at_ms, updated_at_ms)
           VALUES (?, '2026-12-10', 'ancient_game_hash', 'chesscom', 4, 20, ?, ?)`,
        )
        .run(user.id, eightDaysAgo, eightDaysAgo);
      h.rawSqlite
        .prepare(
          `INSERT INTO ext_daily_previews (user_id, date_vn, preview_hits, updated_at_ms)
           VALUES (?, '2026-12-10', 9, ?)`,
        )
        .run(user.id, eightDaysAgo);
      h.rawSqlite
        .prepare(
          `INSERT INTO ext_auth_handoffs (handoff_id, session_token, user_id, expires_at_ms, created_at_ms)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run('f'.repeat(64), token, user.id, baseNow - 1000, baseNow - 60_000);

      const d1Service = createCloudflareD1Service(h.mockD1);
      await d1Service.purgeTestAndSpamAccountsBatch(500, baseNow);

      expect(
        h.rawSqlite
          .prepare("SELECT 1 FROM ext_daily_games WHERE game_hash = 'ancient_game_hash'")
          .get(),
      ).toBeUndefined();
      expect(
        h.rawSqlite
          .prepare("SELECT 1 FROM ext_daily_previews WHERE date_vn = '2026-12-10'")
          .get(),
      ).toBeUndefined();
      expect(
        h.rawSqlite
          .prepare('SELECT 1 FROM ext_auth_handoffs WHERE handoff_id = ?')
          .get('f'.repeat(64)),
      ).toBeUndefined();
      // Active game from today remains intact
      expect(
        h.rawSqlite
          .prepare("SELECT 1 FROM ext_daily_games WHERE game_hash = 'ttl_game_hash_0002'")
          .get(),
      ).toBeDefined();
    } finally {
      h.close();
    }
  });

  it('4. [MEDIUM-01..04] enforces HSTS + no-referrer OAuth 302, fail-closed HKDF OAuth state secret, 60s/512KB/100-row Google Form guard, Node friends rate-limit, and private TTS cache', async () => {
    // @ts-expect-error Node fs module
    const fs = await import('node:fs');
    // @ts-expect-error Node path module
    const path = await import('node:path');
    // @ts-expect-error Node stream module
    const { Readable } = await import('node:stream');
    const { deriveOAuthStateHmacKey } = await import('../../../cloudflare/extBillingService.mjs');
    const {
      computeFormSubmissionHash,
      resetGoogleFormSyncThrottleForTests,
      syncGoogleFormVoiceRewards,
      SYNC_COOLDOWN_MS,
    } = await import('../../../cloudflare/googleFormRewardSync.mjs');
    // @ts-expect-error .mjs module
    const { handleDbApiHttpRequest } = await import('../../../backend/dbHttpHandler.mjs');
    // @ts-expect-error .mjs module
    const { createDuckChessDatabase } = await import('../../../backend/duckchessDb.mjs');

    const repoRoot = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();

    // 4A. [MEDIUM-01] Hardcoded fallback string completely eliminated; deriveOAuthStateHmacKey fails closed (503) when missing/short
    const billingSrc = fs.readFileSync(
      path.join(repoRoot, 'cloudflare', 'extBillingService.mjs'),
      'utf8',
    );
    expect(billingSrc).not.toContain('duckchess-ext-oauth-state-fallback');
    await expect(deriveOAuthStateHmacKey({})).rejects.toMatchObject({ statusCode: 503 });
    await expect(
      deriveOAuthStateHmacKey({ GOOGLE_CLIENT_SECRET: 'too_short' }),
    ).rejects.toMatchObject({ statusCode: 503 });

    const hNoSecret = await createIsolatedExtWorkerHarness({
      OAUTH_STATE_HMAC_SECRET: '',
      VOICE_GRANT_HMAC_SECRET: '',
      GOOGLE_CLIENT_SECRET: 'short_123',
    });
    try {
      const failClosedStart = await hNoSecret.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/auth/google/start', {
          method: 'GET',
          headers: { 'CF-Connecting-IP': '198.51.100.60' },
        }),
        hNoSecret.env,
        hNoSecret.ctx,
      );
      expect(failClosedStart.status).toBe(503);
    } finally {
      hNoSecret.close();
    }

    // 4B. [MEDIUM-02] HSTS present on Worker responses + public/_headers, and `Referrer-Policy: no-referrer` on OAuth 302
    const h = await createIsolatedExtWorkerHarness();
    try {
      const healthRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/healthz'),
        h.env,
        h.ctx,
      );
      expect(healthRes.headers.get('strict-transport-security')).toBe(
        'max-age=31536000; includeSubDomains',
      );

      const oauthStartRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/auth/google/start', {
          method: 'GET',
          headers: { 'CF-Connecting-IP': '198.51.100.61' },
        }),
        h.env,
        h.ctx,
      );
      expect(oauthStartRes.status).toBe(302);
      expect(oauthStartRes.headers.get('referrer-policy')).toBe('no-referrer');
      expect(oauthStartRes.headers.get('strict-transport-security')).toBe(
        'max-age=31536000; includeSubDomains',
      );
    } finally {
      h.close();
    }

    const publicHeaders = fs.readFileSync(path.join(repoRoot, 'public', '_headers'), 'utf8');
    expect(publicHeaders).toContain('Strict-Transport-Security: max-age=31536000; includeSubDomains');

    // 4C. [MEDIUM-03] Google Form Sync >= 60s server cooldown (not bypassable), 512KB stream cap, 100-row cap, content-based hash
    expect(SYNC_COOLDOWN_MS).toBeGreaterThanOrEqual(60_000);
    const hash1 = await computeFormSubmissionHash({
      timestamp: '12/28/2026 10:00:00',
      publicCodes: ['DC-100001'],
      usernames: ['kythu_a'],
      ratingCell: '5 sao',
      reviewCell: 'Ứng dụng học cờ tuyệt vời!',
    });
    const hash2 = await computeFormSubmissionHash({
      timestamp: '12/28/2026   10:00:00 ',
      publicCodes: ['dc-100001'],
      usernames: ['KYTHU_A'],
      ratingCell: ' 5 SAO ',
      reviewCell: 'ứng dụng   học cờ tuyệt vời!',
    });
    expect(hash1).toBe(hash2);

    resetGoogleFormSyncThrottleForTests();
    let fetchHits = 0;
    const rows140 = [
      '"Timestamp","ID","Rating","Feature","Review"',
      ...Array.from({ length: 140 }, (_, idx) =>
        `"12/28/2026 10:00:${String(idx % 60).padStart(2, '0')}","DC-${String(200000 + idx)}","5","","Bài học chiến thuật số ${idx} rất hay"`,
      ),
    ].join('\n');

    const mockGrantCalls: string[] = [];
    const mockFormDb = {
      grantVoiceFromFormSubmission: async ({ publicCodes }: { publicCodes: string[] }) => {
        mockGrantCalls.push(publicCodes[0]);
        return { granted: false };
      },
    };

    const firstSync = await syncGoogleFormVoiceRewards({
      db: mockFormDb,
      csvUrl: 'https://docs.google.com/spreadsheets/d/test/export?format=csv',
      nowMs: 1_700_000_000_000,
      fetchImpl: async () => {
        fetchHits += 1;
        return new Response(rows140, { status: 200 });
      },
    });
    expect(firstSync.synced).toBe(true);
    expect(firstSync.rowsChecked).toBe(100);
    expect(mockGrantCalls).toHaveLength(100);
    expect(mockGrantCalls[0]).toBe('DC-200040'); // Only the last 100 rows (indices 40..139)

    // Immediate second call within 60s MUST be throttled even if caller passes `force: true`
    const secondSync = await syncGoogleFormVoiceRewards({
      db: mockFormDb,
      csvUrl: 'https://docs.google.com/spreadsheets/d/test/export?format=csv',
      force: true,
      nowMs: 1_700_000_010_000,
      fetchImpl: async () => {
        fetchHits += 1;
        return new Response(rows140, { status: 200 });
      },
    });
    expect(secondSync.synced).toBe(false);
    expect(secondSync.throttled).toBe(true);
    expect(fetchHits).toBe(1);

    // Oversized > 512 KB CSV stream MUST abort cleanly with `tooLarge: true`
    resetGoogleFormSyncThrottleForTests();
    const giantChunk = new Uint8Array(300_000).fill(65);
    const giantStream = new ReadableStream({
      start(controller) {
        controller.enqueue(giantChunk);
        controller.enqueue(giantChunk); // 600 KB > 524,288 bytes
        controller.close();
      },
    });
    const oversizedSync = await syncGoogleFormVoiceRewards({
      db: mockFormDb,
      csvUrl: 'https://docs.google.com/spreadsheets/d/test/export?format=csv',
      nowMs: 1_700_000_100_000,
      fetchImpl: async () => new Response(giantStream, { status: 200 }),
    });
    expect(oversizedSync.synced).toBe(false);
    expect(oversizedSync.tooLarge).toBe(true);

    // 4D. [MEDIUM-04] Dockerfile non-root + HEALTHCHECK, backend/Dockerfile removed, wrangler wildcards, Node /friends/respond rate-limit
    const dockerfileTxt = fs.readFileSync(path.join(repoRoot, 'Dockerfile'), 'utf8');
    expect(dockerfileTxt).toContain('USER node');
    expect(dockerfileTxt).toContain('HEALTHCHECK');
    expect(fs.existsSync(path.join(repoRoot, 'backend', 'Dockerfile'))).toBe(false);

    const wranglerTxt = fs.readFileSync(path.join(repoRoot, 'wrangler.jsonc'), 'utf8');
    expect(wranglerTxt).toContain('/*mahiru_pack/*');
    expect(wranglerTxt).toContain('/*dopamine_pack/*');
    expect(wranglerTxt).toContain('/*aatrox_pack/*');

    const ttsSrc = fs.readFileSync(path.join(repoRoot, 'backend', 'ttsEngine.mjs'), 'utf8');
    expect(ttsSrc).not.toContain('max-age=86400');
    expect(ttsSrc).toContain("cacheControl: 'private, no-store'");

    const nodeDb = createDuckChessDatabase(':memory:');
    try {
      const reg = nodeDb.registerAccount({
        username: 'node_friend_rl',
        password: 'StrongPassword#2026',
        displayName: 'Node RL',
        acceptTerms: true,
        acceptPrivacy: true,
      });

      let nodeHit429 = false;
      for (let i = 0; i < 25; i += 1) {
        const status = await new Promise<number>((resolve) => {
          const req = Object.assign(
            Readable.from([JSON.stringify({ targetUserId: 'nobody', action: 'reject' })]),
            {
              method: 'POST',
              url: '/api/db/friends/respond',
              headers: {
                host: 'localhost:8080',
                'content-type': 'application/json',
                authorization: `Bearer ${reg.token}`,
              },
              socket: { remoteAddress: '127.0.0.1' },
            },
          );
          const res = {
            statusCode: 200,
            setHeader() {},
            end() {
              resolve(this.statusCode);
            },
          };
          void handleDbApiHttpRequest(req, res, nodeDb);
        });
        if (status === 429) {
          nodeHit429 = true;
          break;
        }
      }
      expect(nodeHit429).toBe(true);
    } finally {
      nodeDb.close();
    }
  });
});
