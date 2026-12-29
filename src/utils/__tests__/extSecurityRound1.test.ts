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
      if (/^\s*(?:SELECT|PRAGMA)\b/i.test(sql)) {
        return {
          success: true,
          results: rawSqlite.prepare(sql).all(...boundArgs),
          meta: { changes: 0 },
        };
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

function decodeSignedStatePayload(locationHdr: string): Record<string, unknown> {
  const locUrl = new URL(locationHdr);
  const [stateB64] = (locUrl.searchParams.get('state') || '').split('.');
  return JSON.parse(atob(stateB64.replace(/-/g, '+').replace(/_/g, '/')));
}

describe('Round-1 & Round-2 Backend & Infrastructure Security Remediation Suite', () => {
  beforeEach(async () => {
    const securityGuard = await import('../../../cloudflare/securityGuard.mjs');
    securityGuard.__setRateLimitBypassForTests(false);
    securityGuard.__resetMemoryRateLimits();
    const gform = await import('../../../cloudflare/googleFormRewardSync.mjs');
    gform.resetGoogleFormSyncThrottleForTests();
  });

  it('1. [CRITICAL-01 & MEDIUM-04/05] enforces IP-bound PKCE handoff, 3-factor dc_ext_hinit cookie + Sec-Fetch-Site + Referer on /google/start, !window.opener popup guard, Google password lock (403), and @/# normalized account rate-limiting', async () => {
    const h = await createIsolatedExtWorkerHarness();
    const { sha256Hex } = await import('../../../cloudflare/extBillingService.mjs');
    // @ts-expect-error .mjs module
    const { createCloudflareD1Service } = await import('../../../cloudflare/d1Service.mjs');
    // @ts-expect-error .mjs module
    const { createDuckChessDatabase } = await import('../../../backend/duckchessDb.mjs');
    try {
      const pollVerifier = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
      const handoffChallenge = await sha256Hex(pollVerifier);

      // 1A. Anti-Fixation: Foreign Referer (Discord) strips handoff challenge to "" and does NOT issue dc_ext_hinit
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
      expect(discordClickRes.headers.get('referrer-policy')).toBe('no-referrer');
      expect(discordClickRes.headers.get('set-cookie')).toBeNull();
      const discordHtml = await discordClickRes.text();
      expect(discordHtml).toContain('data-handoff=""');
      expect(discordHtml).not.toContain(handoffChallenge);

      // 1B. Direct 1-click phishing link to `/api/ext/auth/google/start?handoff=...` with NO Referer / NO cookie -> strips `state.h` to ""
      const noRefererPhish = await h.cfWorker.fetch(
        new Request(
          `https://duckchess.chesstutor.workers.dev/api/ext/auth/google/start?handoff=${handoffChallenge}`,
          {
            method: 'GET',
            headers: { 'CF-Connecting-IP': '198.51.100.11' },
          },
        ),
        h.env,
        h.ctx,
      );
      expect(noRefererPhish.status).toBe(302);
      expect(decodeSignedStatePayload(noRefererPhish.headers.get('location') || '').h).toBe('');

      // Legitimate popup open sets `dc_ext_hinit` cookie and renders `!window.opener` warning checkbox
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
      const setCookieHdr = legitPopupRes.headers.get('set-cookie') || '';
      expect(setCookieHdr).toContain(`dc_ext_hinit=${handoffChallenge}`);
      expect(setCookieHdr).toContain('HttpOnly');
      const popupHtml = await legitPopupRes.text();
      expect(popupHtml).toContain(`data-handoff="${handoffChallenge}"`);
      expect(popupHtml).toContain('id="dc-handoff-warn"');
      expect(popupHtml).toContain('referrerpolicy="same-origin"');

      // Also verify popup.js contains `!hasOpener` handoff reset & `history.replaceState` cleanup
      const popupJsRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/auth/popup.js'),
        h.env,
        h.ctx,
      );
      const popupJsTxt = await popupJsRes.text();
      expect(popupJsTxt).toContain('window.history.replaceState(null, "", "/ext-auth")');
      expect(popupJsTxt).toContain('if (rawHandoffId && !hasOpener)');

      // Missing `Sec-Fetch-Site: same-origin` (even WITH cookie & Referer) MUST strip `state.h` to ""
      const crossSiteFetchRes = await h.cfWorker.fetch(
        new Request(
          `https://duckchess.chesstutor.workers.dev/api/ext/auth/google/start?handoff=${handoffChallenge}`,
          {
            method: 'GET',
            headers: {
              Cookie: `dc_ext_hinit=${handoffChallenge}`,
              Referer: 'https://duckchess.chesstutor.workers.dev/ext-auth',
              'Sec-Fetch-Site': 'cross-site',
              'CF-Connecting-IP': '198.51.100.12',
            },
          },
        ),
        h.env,
        h.ctx,
      );
      expect(decodeSignedStatePayload(crossSiteFetchRes.headers.get('location') || '').h).toBe('');

      // Missing `dc_ext_hinit` cookie (even WITH `Sec-Fetch-Site: same-origin` & Referer) MUST strip `state.h` to ""
      const missingCookieStartRes = await h.cfWorker.fetch(
        new Request(
          `https://duckchess.chesstutor.workers.dev/api/ext/auth/google/start?handoff=${handoffChallenge}`,
          {
            method: 'GET',
            headers: {
              Referer: 'https://duckchess.chesstutor.workers.dev/ext-auth',
              'Sec-Fetch-Site': 'same-origin',
              'CF-Connecting-IP': '198.51.100.12',
            },
          },
        ),
        h.env,
        h.ctx,
      );
      expect(decodeSignedStatePayload(missingCookieStartRes.headers.get('location') || '').h).toBe(
        '',
      );

      // All 3 factors valid (`Sec-Fetch-Site: same-origin` + same-origin `Referer` + matching `dc_ext_hinit`) -> preserves `state.h`!
      const validGoogleStartRes = await h.cfWorker.fetch(
        new Request(
          `https://duckchess.chesstutor.workers.dev/api/ext/auth/google/start?handoff=${handoffChallenge}`,
          {
            method: 'GET',
            headers: {
              Cookie: `dc_ext_hinit=${handoffChallenge}`,
              Referer: 'https://duckchess.chesstutor.workers.dev/ext-auth',
              'Sec-Fetch-Site': 'same-origin',
              'CF-Connecting-IP': '198.51.100.12',
            },
          },
        ),
        h.env,
        h.ctx,
      );
      expect(decodeSignedStatePayload(validGoogleStartRes.headers.get('location') || '').h).toBe(
        handoffChallenge,
      );
      expect(validGoogleStartRes.headers.get('set-cookie') || '').toContain('dc_ext_hinit=;');

      // 1C. Register account from victim IP `198.51.100.12` attaching `handoffId: handoffChallenge`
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

      // GET /api/ext/auth/poll MUST return 405
      const getPollRes = await h.cfWorker.fetch(
        new Request(
          `https://duckchess.chesstutor.workers.dev/api/ext/auth/poll?handoff=${handoffChallenge}`,
          { method: 'GET', headers: { 'CF-Connecting-IP': '198.51.100.12' } },
        ),
        h.env,
        h.ctx,
      );
      expect(getPollRes.status).toBe(405);

      // 1D. Cross-device attacker polling WITH the exact `pollVerifier` from a DIFFERENT IP (`203.0.113.99`) MUST get `ready: false`!
      const crossIpPollRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/auth/poll', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '203.0.113.99',
          },
          body: JSON.stringify({ pollVerifier }),
        }),
        h.env,
        h.ctx,
      );
      expect(crossIpPollRes.status).toBe(200);
      expect(await crossIpPollRes.json()).toEqual({ ok: true, ready: false });

      // Wrong verifier from same IP (`198.51.100.12`) also returns `ready: false`
      const wrongVerifierRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/auth/poll', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '198.51.100.12',
          },
          body: JSON.stringify({ pollVerifier: handoffChallenge }),
        }),
        h.env,
        h.ctx,
      );
      expect(await wrongVerifierRes.json()).toEqual({ ok: true, ready: false });

      // 1E. Same-IP (`198.51.100.12`) legitimate client with `pollVerifier` consumes atomically ONCE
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
      expect([bodyA, bodyB].filter((r) => r.ready === true)).toHaveLength(1);
      expect([bodyA, bodyB].filter((r) => r.ready === false)).toHaveLength(1);

      // 1F. Google OAuth account (`provider === 'google'`, no `password_hash`) CANNOT set password via `changePassword` (403)
      const d1Svc = createCloudflareD1Service(h.mockD1);
      const googleLogin = await d1Svc.loginOrCreateVerifiedGoogleUser({
        sub: 'google-sub-123456789',
        email: 'googleplayer@example.com',
        displayName: 'Google Player',
      });
      const hijackPwdRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/auth/password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${googleLogin.token}`,
            'CF-Connecting-IP': '198.51.100.15',
          },
          body: JSON.stringify({ newPassword: 'AttackerPassword#1' }),
        }),
        h.env,
        h.ctx,
      );
      expect(hijackPwdRes.status).toBe(403);

      // Also verify Node SQLite `duckchessDb.changePassword` blocks Google accounts (403)
      const nodeDb = createDuckChessDatabase(':memory:');
      try {
        nodeDb.db
          .prepare(
            `INSERT INTO users (id, username, public_code, password_hash, display_name, provider, avatar_color, elo_rating, tier, xp, streak, is_pro, onboarding_completed, learner_track, profile_json, created_at, updated_at)
             VALUES ('g_node_1', 'g_node_user', 'DC-999111', NULL, 'G Node', 'google', '#22c55e', 400, 'beginner', 0, 1, 1, 0, 'unassigned', '{}', '2026-12-28T00:00:00.000Z', '2026-12-28T00:00:00.000Z')`,
          )
          .run();
        expect(() =>
          nodeDb.changePassword('g_node_1', { newPassword: 'AttackerPassword#1' }),
        ).toThrow(/Google/);
      } finally {
        nodeDb.close();
      }

      // 1G. `@victim`, `@@victim`, `#@victim` share the exact same `auth_login_acct` brute-force bucket!
      const variants = [
        'pkce_hero',
        '@pkce_hero',
        '@@pkce_hero',
        '#@pkce_hero',
        '###pkce_hero',
        '@@@PKCE_HERO',
        '#@@pkce_hero',
      ];
      let hit429OnPrefixed = false;
      for (let i = 0; i < variants.length; i += 1) {
        const loginAttempt = await h.cfWorker.fetch(
          new Request('https://duckchess.chesstutor.workers.dev/api/ext/auth/account/login', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-DuckChess-Client': 'ext-popup-v26',
              'CF-Connecting-IP': `203.0.113.${50 + i}`,
            },
            body: JSON.stringify({
              identifier: variants[i],
              password: `WrongPassword_${i}`,
            }),
          }),
          h.env,
          h.ctx,
        );
        if (loginAttempt.status === 429) {
          hit429OnPrefixed = true;
          break;
        }
      }
      expect(hit429OnPrefixed).toBe(true);
    } finally {
      h.close();
    }
  }, 20000);

  it('2. [HIGH-01] fails closed (503) when VIETQR_ACCOUNT_NO is unset, enforces account match, leading \\bDUCK boundary, namespaced sepayId, unmatched_user retry, and atomic d1.batch rollback', async () => {
    // 2A. Fail-closed 503 when `VIETQR_ACCOUNT_NO` is missing or < 6 chars
    const hUnconf = await createIsolatedExtWorkerHarness({ VIETQR_ACCOUNT_NO: '' });
    try {
      const unconfRes = await hUnconf.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/webhook/sepay', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Apikey ${hUnconf.env.SEPAY_WEBHOOK_SECRET}`,
            'CF-Connecting-IP': '198.51.100.29',
          },
          body: JSON.stringify({
            id: '7000',
            accountNumber: '0987654321',
            transferType: 'in',
            transferAmount: 20000,
            content: 'DUCK100001',
          }),
        }),
        hUnconf.env,
        hUnconf.ctx,
      );
      expect(unconfRes.status).toBe(503);
    } finally {
      hUnconf.close();
    }

    const h = await createIsolatedExtWorkerHarness();
    const { extractPublicCodeCandidateFromTransfer } = await import(
      '../../../cloudflare/extBillingService.mjs'
    );
    try {
      // 2B. Leading word-boundary regex prevents false match on embedded bank reference strings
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

      // 2C. Beneficiary account mismatch MUST be ignored (no VIP granted)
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
        success: true,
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

      // 2D. `unmatched_user` retry -> transitions to `credited`
      const unmatchedRes = await postSepay({
        id: '7002',
        accountNumber: '0987-654-321',
        transferType: 'in',
        transferAmount: 20000,
        content: 'CHUYEN TIEN KHONG CO MA',
      });
      expect(await unmatchedRes.json()).toEqual({
        ok: true,
        success: true,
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

      // Duplicate delivery after `credited` MUST return `duplicate: true`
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

      // 2E. Atomic `d1.batch` rollback on transient failure + clean retry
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

  it('3. [HIGH-02 & MEDIUM-01/02] blocks guest/quick (403), caps previewOnly at 18/day, enforces 45m idle TTL via updated_at_ms + 3h cap + ply 6->3 regression (409), runs idempotent 0005/0006 SQL migrations, and purges >30d sessions in cron', async () => {
    // @ts-expect-error Node fs module
    const fs = await import('node:fs');
    // @ts-expect-error Node path module
    const path = await import('node:path');
    const h = await createIsolatedExtWorkerHarness();
    const { consumeDailyGameForUser, MAX_DAILY_PREVIEW_HITS } = await import(
      '../../../cloudflare/extBillingService.mjs'
    );
    // @ts-expect-error .mjs module
    const { createCloudflareD1Service } = await import('../../../cloudflare/d1Service.mjs');
    try {
      // 3A. Ephemeral `quick` account MUST be rejected with 403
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

      // 3B. Pre-ply-4 `previewOnly` cap: 18 hits allowed, 19th blocked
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

      // 3C. Ply regression from `last_ply = 6` back to `ply = 3` (sub-10 early resign & rematch reuse) MUST return 409 STALE_GAME_HASH!
      await consumeDailyGameForUser(
        h.mockD1,
        user,
        { gameHash: 'short_game_hash_0001', site: 'chesscom', ply: 6 },
        h.env,
        baseNow,
      );
      const regressed6To3 = await consumeDailyGameForUser(
        h.mockD1,
        user,
        { gameHash: 'short_game_hash_0001', site: 'chesscom', ply: 3 },
        h.env,
        baseNow + 60_000,
      );
      expect(regressed6To3.ok).toBe(false);
      expect(regressed6To3.httpStatus).toBe(409);
      expect(regressed6To3.code).toBe('STALE_GAME_HASH');

      // Also verify HTTP 409 response via Worker fetch when regressing from ply=8 to ply=4
      await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/quota/consume', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'CF-Connecting-IP': '198.51.100.42',
          },
          body: JSON.stringify({ gameHash: 'live_game_hash_0002', site: 'chesscom', ply: 8 }),
        }),
        h.env,
        h.ctx,
      );
      const regressed8To4Http = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/quota/consume', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'CF-Connecting-IP': '198.51.100.42',
          },
          body: JSON.stringify({ gameHash: 'live_game_hash_0002', site: 'chesscom', ply: 4 }),
        }),
        h.env,
        h.ctx,
      );
      expect(regressed8To4Http.status).toBe(409);
      expect(await regressed8To4Http.json()).toMatchObject({
        ok: false,
        code: 'STALE_GAME_HASH',
      });

      // 3D. 45-minute IDLE TTL tracked via `updated_at_ms` (long game active at t=0, t=30m, t=55m stays valid; idle 46m -> 409; >3h -> 409)
      await consumeDailyGameForUser(
        h.mockD1,
        user,
        { gameHash: 'classical_long_game_03', site: 'lichess', ply: 4 },
        h.env,
        baseNow,
      );
      const activeAt30m = await consumeDailyGameForUser(
        h.mockD1,
        user,
        { gameHash: 'classical_long_game_03', site: 'lichess', ply: 24 },
        h.env,
        baseNow + 30 * 60_000,
      );
      expect(activeAt30m.allowed).toBe(true);
      expect(activeAt30m.alreadyCounted).toBe(true);

      // At t = 55m (55m > 45m since creation, ONLY 25m since `updated_at_ms` at t = 30m) -> MUST STILL BE ALLOWED!
      const activeAt55m = await consumeDailyGameForUser(
        h.mockD1,
        user,
        { gameHash: 'classical_long_game_03', site: 'lichess', ply: 42 },
        h.env,
        baseNow + 55 * 60_000,
      );
      expect(activeAt55m.allowed).toBe(true);
      expect(activeAt55m.alreadyCounted).toBe(true);

      // At t = 55m + 46m = 101m (46m idle since last `updated_at_ms`) -> MUST return 409 STALE_GAME_HASH!
      const idle46m = await consumeDailyGameForUser(
        h.mockD1,
        user,
        { gameHash: 'classical_long_game_03', site: 'lichess', ply: 44 },
        h.env,
        baseNow + 101 * 60_000,
      );
      expect(idle46m.ok).toBe(false);
      expect(idle46m.httpStatus).toBe(409);
      expect(idle46m.code).toBe('STALE_GAME_HASH');

      // 3E. Idempotent SQLite rebuild migrations 0005 & 0006 MUST execute cleanly even AFTER `ensureExtensionTables` already ran!
      const repoRoot = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();
      const mig0005 = fs.readFileSync(
        path.join(repoRoot, 'cloudflare', 'migrations', '0005_ext_security_round1.sql'),
        'utf8',
      );
      const mig0006 = fs.readFileSync(
        path.join(repoRoot, 'cloudflare', 'migrations', '0006_ext_handoff_ip_binding.sql'),
        'utf8',
      );
      expect(() => h.rawSqlite.exec(mig0005)).not.toThrow();
      expect(() => h.rawSqlite.exec(mig0006)).not.toThrow();
      // Running a second time is also 100% idempotent
      expect(() => h.rawSqlite.exec(mig0005)).not.toThrow();
      expect(() => h.rawSqlite.exec(mig0006)).not.toThrow();

      // 3F. Cron D1 cleanup purges >7-day `ext_daily_games` / `ext_daily_previews`, expired `ext_auth_handoffs`, AND >30-day `sessions`!
      const eightDaysAgo = baseNow - 8 * 86_400_000;
      const fortyDaysAgoIso = new Date(baseNow - 40 * 86_400_000).toISOString();
      const staleSessionToken = 'e'.repeat(64);

      h.rawSqlite
        .prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)')
        .run(staleSessionToken, user.id, fortyDaysAgoIso);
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
          `INSERT INTO ext_auth_handoffs (handoff_id, session_token, user_id, ip_hash, expires_at_ms, created_at_ms)
           VALUES (?, ?, ?, 'ip_abc', ?, ?)`,
        )
        .run('f'.repeat(64), token, user.id, baseNow - 1000, baseNow - 60_000);

      const d1Service = createCloudflareD1Service(h.mockD1);
      await d1Service.purgeTestAndSpamAccountsBatch(500, baseNow);

      expect(
        h.rawSqlite.prepare('SELECT 1 FROM sessions WHERE token = ?').get(staleSessionToken),
      ).toBeUndefined();
      expect(
        h.rawSqlite.prepare('SELECT 1 FROM sessions WHERE token = ?').get(token),
      ).toBeDefined();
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
    } finally {
      h.close();
    }
  });

  it('4. [HIGH-02 & MEDIUM-01..05] enforces HSTS, OPTIONS 204 security headers, fail-closed HKDF OAuth state, 60s/512KB/100-row Google Form guard, percent-encoded voice pack protection, and Node rate limits', async () => {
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

    // 4A. Hardcoded fallback string completely eliminated; deriveOAuthStateHmacKey fails closed (503) when missing/short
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

    // 4B. HSTS + OPTIONS 204 security headers + OAuth 302 no-referrer + internal percent-encoded voice pack blocking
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

      const optionsRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/quota/status', {
          method: 'OPTIONS',
          headers: { Origin: 'https://www.chess.com' },
        }),
        h.env,
        h.ctx,
      );
      expect(optionsRes.status).toBe(204);
      expect(optionsRes.headers.get('strict-transport-security')).toBe(
        'max-age=31536000; includeSubDomains',
      );
      expect(optionsRes.headers.get('x-content-type-options')).toBe('nosniff');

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

      // Internal percent-encoded & uppercase voice pack bypass paths MUST return 403
      for (const p of [
        '/_mahiru%5Fpack/audio/pack_meta.json',
        '/%5F%6Dahiru_pack/audio/pack_meta.json',
        '/_MAHIRU_PACK/audio/pack_meta.json',
      ]) {
        const packBypassRes = await h.cfWorker.fetch(
          new Request(`https://duckchess.chesstutor.workers.dev${p}`),
          h.env,
          h.ctx,
        );
        expect(packBypassRes.status).toBe(403);
      }
    } finally {
      h.close();
    }

    const publicHeaders = fs.readFileSync(path.join(repoRoot, 'public', '_headers'), 'utf8');
    expect(publicHeaders).toContain('Strict-Transport-Security: max-age=31536000; includeSubDomains');

    // 4C. Google Form Sync >= 60s server cooldown, 512KB stream cap, 100-row cap, content-based hash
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
    expect(mockGrantCalls[0]).toBe('DC-200040');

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

    resetGoogleFormSyncThrottleForTests();
    const giantChunk = new Uint8Array(300_000).fill(65);
    const giantStream = new ReadableStream({
      start(controller) {
        controller.enqueue(giantChunk);
        controller.enqueue(giantChunk);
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

    // 4D. [HIGH-02 & MEDIUM-04] Dockerfile non-root, wrangler `/*%*` & `/_*` globs, TTS no-store, Node rate-limits
    const dockerfileTxt = fs.readFileSync(path.join(repoRoot, 'Dockerfile'), 'utf8');
    expect(dockerfileTxt).toContain('USER node');
    expect(dockerfileTxt).toContain('HEALTHCHECK');
    expect(fs.existsSync(path.join(repoRoot, 'backend', 'Dockerfile'))).toBe(false);

    const wranglerTxt = fs.readFileSync(path.join(repoRoot, 'wrangler.jsonc'), 'utf8');
    expect(wranglerTxt).toContain('"/_*"');
    expect(wranglerTxt).toContain('"/*%*"');

    const ttsSrc = fs.readFileSync(path.join(repoRoot, 'backend', 'ttsEngine.mjs'), 'utf8');
    expect(ttsSrc).not.toContain('max-age=86400');
    expect(ttsSrc).toContain("cacheControl: 'private, no-store'");
    expect(ttsSrc).toContain('node_voice_status:');
    expect(ttsSrc).toContain('node_voice_asset:');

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

  it('5. [ROUND-5 CRITICAL-01, HIGH-01, MEDIUM-01, MEDIUM-02] blocks ply>=8 _s<N>_ quota coalescing bypass, prevents 24h false lockout on registration error, enforces cross-route 1/24h creation across /api/db/auth/*, normalizes IPv6 /64 + COUNT(*), and runs idempotent 0007 SQL migration', async () => {
    // @ts-expect-error Node fs module
    const fs = await import('node:fs');
    // @ts-expect-error Node path module
    const path = await import('node:path');
    const h = await createIsolatedExtWorkerHarness();
    const {
      hashClientIdentifier,
      normalizeClientIdentifierForHash,
    } = await import('../../../cloudflare/securityGuard.mjs');
    const { consumeDailyGameForUser } = await import('../../../cloudflare/extBillingService.mjs');
    // @ts-expect-error .mjs module
    const { createCloudflareD1Service } = await import('../../../cloudflare/d1Service.mjs');

    try {
      // 5A. MEDIUM-01: IPv4-mapped & IPv6 /64 subnet normalization
      expect(normalizeClientIdentifierForHash('::ffff:198.51.100.88')).toBe('198.51.100.88');
      expect(normalizeClientIdentifierForHash('[0:0:0:0:0:ffff:c633:6458]')).toBe('198.51.100.88');
      expect(
        normalizeClientIdentifierForHash('2402:800:61c4:abcd:1111:2222:3333:4444'),
      ).toBe('2402:0800:61c4:abcd::/64');
      expect(await hashClientIdentifier('2402:800:61c4:abcd::1')).toBe(
        await hashClientIdentifier('2402:0800:61c4:abcd:9999:aaaa:bbbb:cccc'),
      );

      // 5B. HIGH-01: Registration validation errors (duplicate username / short password) do NOT burn the 1/24h slot;
      //     once 1 account succeeds, /api/ext/auth/account/register, /api/db/auth/register, and quick->password upgrade all return 429!
      const testIp = '198.51.100.88';
      const invalidShortPwd = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/auth/account/register', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-DuckChess-Client': 'ext-v271',
            'CF-Connecting-IP': testIp,
          },
          body: JSON.stringify({
            username: 'r5_valid_user',
            password: '123',
            displayName: 'Too Short',
            acceptTerms: true,
            acceptPrivacy: true,
          }),
        }),
        h.env,
        h.ctx,
      );
      expect(invalidShortPwd.status).toBe(400);

      // Retry immediately with valid password succeeds (200 OK — zero false 24h lockout!)
      const validReg1 = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/auth/account/register', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-DuckChess-Client': 'ext-v271',
            'CF-Connecting-IP': testIp,
          },
          body: JSON.stringify({
            username: 'r5_valid_user',
            password: 'StrongPassword#2026',
            displayName: 'R5 Valid User',
            acceptTerms: true,
            acceptPrivacy: true,
          }),
        }),
        h.env,
        h.ctx,
      );
      expect(validReg1.status).toBe(200);
      const reg1Data = (await validReg1.json()) as {
        token: string;
        user: { id: string; username: string; displayName: string; publicCode: string; provider: string };
      };

      // Cross-route POST /api/db/auth/register from same IP (and IPv4-mapped IPv6!) -> 429!
      const crossDbReg = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/auth/register', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-DuckChess-Client': 'web',
            'CF-Connecting-IP': '::ffff:198.51.100.88',
          },
          body: JSON.stringify({
            username: 'r5_bypass_db',
            password: 'StrongPassword#2026',
            displayName: 'Bypass DB',
            acceptTerms: true,
            acceptPrivacy: true,
          }),
        }),
        h.env,
        h.ctx,
      );
      expect(crossDbReg.status).toBe(429);

      // Cross-route quick -> password upgrade via POST /api/db/auth/password on same IP -> 429!
      const quickRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/auth/oauth', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'CF-Connecting-IP': testIp,
          },
          body: JSON.stringify({
            provider: 'quick',
            displayName: 'Quick To Upgrade',
            acceptTerms: true,
            acceptPrivacy: true,
          }),
        }),
        h.env,
        h.ctx,
      );
      const quickJson = (await quickRes.json()) as { token: string };
      const upgradeRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/auth/password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${quickJson.token}`,
            'CF-Connecting-IP': testIp,
          },
          body: JSON.stringify({ newPassword: 'StrongPassword#2026' }),
        }),
        h.env,
        h.ctx,
      );
      expect(upgradeRes.status).toBe(429);

      // 5C. CRITICAL-01 & MEDIUM-01:
      // Play 3 games on Account 1 (`2402:800:61c4:9999::10`) + 2 games with IDENTICAL game_hash on Account 2 (`2402:800:61c4:9999::20`),
      // then verify Game 6 at `ply = 12` (`ply >= 8`) with rotated `_s6_` is REJECTED (`DAILY_LIMIT_REACHED`)!
      const d1Svc = createCloudflareD1Service(h.mockD1);
      const gUser2 = await d1Svc.loginOrCreateVerifiedGoogleUser({
        sub: 'google-sub-r5-second',
        email: 'r5second@example.com',
        displayName: 'R5 Second',
      });
      const nowMs = Date.UTC(2026, 11, 29, 10, 0, 0);
      for (let i = 1; i <= 3; i += 1) {
        const r = await consumeDailyGameForUser(
          h.mockD1,
          reg1Data.user,
          {
            gameHash: `chesscom_white_abcd1234_14_s${i}_e2e4e7e5g1f3b8c6`,
            site: 'chesscom',
            ply: 8,
          },
          h.env,
          nowMs + i * 1000,
          '2402:800:61c4:9999::10',
        );
        expect(r.allowed).toBe(true);
      }
      for (let i = 1; i <= 2; i += 1) {
        const r = await consumeDailyGameForUser(
          h.mockD1,
          gUser2.user,
          {
            // Exact same gameHash strings as Account 1 -> COUNT(*) must count them as Games 4 & 5!
            gameHash: `chesscom_white_abcd1234_14_s${i}_e2e4e7e5g1f3b8c6`,
            site: 'chesscom',
            ply: 8,
          },
          h.env,
          nowMs + 10_000 + i * 1000,
          '2402:0800:61c4:9999:dead:beef:1234:5678',
        );
        expect(r.allowed).toBe(true);
        expect(r.gamesUsedToday).toBe(3 + i);
      }

      // Game 6 at `ply = 12` with rotated `_s6_` on same route prefix MUST be blocked (no coalescing bypass!)
      const blockedPly12 = await consumeDailyGameForUser(
        h.mockD1,
        reg1Data.user,
        {
          gameHash: 'chesscom_white_abcd1234_14_s6_d2d4d7d5c2c4e7e6',
          site: 'chesscom',
          ply: 12,
        },
        h.env,
        nowMs + 25_000,
        '2402:800:61c4:9999::10',
      );
      expect(blockedPly12.allowed).toBe(false);
      expect(blockedPly12.code).toBe('DAILY_LIMIT_REACHED');

      // 5D. MEDIUM-02: Idempotent 0007_ext_daily_games_ip_quota.sql migration
      const repoRoot = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();
      const mig0007 = fs.readFileSync(
        path.join(repoRoot, 'cloudflare', 'migrations', '0007_ext_daily_games_ip_quota.sql'),
        'utf8',
      );
      expect(() => h.rawSqlite.exec(mig0007)).not.toThrow();
      expect(() => h.rawSqlite.exec(mig0007)).not.toThrow();
    } finally {
      h.close();
    }
  });
});
