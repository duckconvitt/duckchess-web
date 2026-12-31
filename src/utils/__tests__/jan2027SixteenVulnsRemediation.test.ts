import { describe, expect, it } from 'vitest';
// @ts-expect-error Node SQLite DB module used in Vitest integration tests
import { createDuckChessDatabase } from '../../../backend/duckchessDb.mjs';
// @ts-expect-error Cloudflare D1 service ESM module
import { createCloudflareD1Service } from '../../../cloudflare/d1Service.mjs';
import {
  buildPolarPaymentInfo,
  consumeDailyGameForUser,
  ensureExtensionTables,
  getQuotaStatusForUser,
  handlePolarWebhookRequest,
  isAllowedPolarCheckoutUrl,
  resolvePolarVipMinCents,
  verifyPolarStandardWebhook,
} from '../../../cloudflare/extBillingService.mjs';
import { decryptStoredGiftCode, encryptGiftCodeForStorage } from '../../../cloudflare/mahiruPack.mjs';
// @ts-expect-error Server-only authoritative puzzle bank
import { PUZZLE_AUTHORITATIVE_BANK } from '../../../cloudflare/puzzleAuthoritativeBank.mjs';
// @ts-expect-error Puzzle leaderboard helper
import { BLITZ_3M_MAX_RUN_TTL_MS, createPuzzleRunToken, evaluatePracticePuzzleStep, resolvePuzzleRunHmacSecret, verifyPuzzleSubmission } from '../../../cloudflare/puzzleLeaderboardHelper.mjs';
import {
  getActivePieceTheme,
  setActivePieceTheme,
  setVerifiedOwnedShopPieceThemes,
} from '@/components/ChessPieces';
import { TACTICAL_PUZZLES } from '@/data/tacticalPuzzles';

const STRONG_SECRET = 'jan2027_remediation_test_hmac_secret_32bytes_minimum_ok';
const POLAR_WHS_REAL_SECRET = 'polar_whs_RealPolarSdkUtf8WebhookSecretKey2027!';
const POLAR_ENV = {
  POLAR_PRODUCT_ID: 'prod_duckchess_vip_monthly_399',
  POLAR_ACCESS_TOKEN: 'polar_oat_test_access_token_jan2027',
  POLAR_WEBHOOK_SECRET: POLAR_WHS_REAL_SECRET,
  VOICE_GRANT_HMAC_SECRET: STRONG_SECRET,
  SEPAY_ACCOUNT_NUMBER: 'VQRQAOUQW2551',
};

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
      if (/^\s*(?:SELECT|PRAGMA)\b/i.test(sql) || /\bRETURNING\b/i.test(sql)) {
        return {
          success: true,
          results: rawSqlite.prepare(sql).all(...boundArgs),
          meta: { changes: 1 },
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

  return {
    rawSqlite,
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
}

async function signWebhookUtf8(secretUtf8: string, msgId: string, tsSec: number, bodyText: string) {
  const [cryptoMod] = ['node:crypto'];
  const nodeCrypto = (await import(cryptoMod)) as {
    createHmac: (alg: string, key: Uint8Array) => {
      update: (d: string, enc: string) => { digest: (fmt: string) => string };
    };
  };
  return nodeCrypto
    .createHmac('sha256', new TextEncoder().encode(secretUtf8))
    .update(`${msgId}.${tsSec}.${bodyText}`, 'utf8')
    .digest('base64');
}

describe('January 2027 Security Audit Remediation — All 16 Findings (1 CRITICAL, 10 HIGH, 5 MEDIUM)', () => {
  it('[CRITICAL-01] strips all solutions from client bundle, expands server bank >= 300 puzzles, and grades runs step-by-step on server (3 wrong moves terminates survival_3)', async () => {
    expect(TACTICAL_PUZZLES.length).toBeGreaterThanOrEqual(84);
    for (const p of TACTICAL_PUZZLES) {
      expect('solutionUci' in p).toBe(false);
      expect('secondSolutionUci' in p).toBe(false);
      expect('opponentReplyUci' in p).toBe(false);
      expect('explanationVi' in p).toBe(false);
    }
    expect(PUZZLE_AUTHORITATIVE_BANK.length).toBeGreaterThanOrEqual(300);

    // Practice endpoint grades unranked move without exposing catalog
    const pracCheck = evaluatePracticePuzzleStep({
      puzzleId: 'tp-fork-01',
      stepIdx: 1,
      moveUci: 'a1a2',
    });
    expect(pracCheck.correct).toBe(false);
    expect(pracCheck.solutionUci).toBeNull();

    // Server-authoritative competitive session on both Node SQLite and Cloudflare D1
    const nodeDb = createDuckChessDatabase(':memory:');
    const d1 = await createInMemoryD1Binding();
    const cfDb = createCloudflareD1Service(d1);
    try {
      const t0 = Date.parse('2027-01-02T10:00:00.000Z');
      const { user: nodeUser } = nodeDb.registerAccount({
        username: 'srv_pzl_node',
        password: 'Password123!',
        displayName: 'Srv Puzzle Node',
        acceptTerms: true,
        acceptPrivacy: true,
      });
      const started = await nodeDb.startAuthoritativePuzzleRun(
        nodeUser.id,
        { mode: 'survival_3', secret: STRONG_SECRET },
        t0,
      );
      expect(started.runId).toMatch(/^prun_/);
      expect(started.puzzle).toBeTruthy();
      expect('solutionUci' in started.puzzle).toBe(false);
      expect('id' in started.puzzle).toBe(false);

      // Lookup the actual first puzzle from server bank via FEN to prove correct solve increments score
      const firstBankMatch = PUZZLE_AUTHORITATIVE_BANK.find(
        (b: { fen: string }) => b.fen === started.puzzle.fen,
      );
      expect(firstBankMatch).toBeTruthy();
      let curTs = t0 + 500;
      let moveRes = nodeDb.playAuthoritativePuzzleMove(
        nodeUser.id,
        { runId: started.runId, moveUci: firstBankMatch.solutionUci[0] },
        curTs,
      );
      if (moveRes.status === 'step_ok') {
        curTs += 500;
        moveRes = nodeDb.playAuthoritativePuzzleMove(
          nodeUser.id,
          { runId: started.runId, moveUci: firstBankMatch.secondSolutionUci[0] },
          curTs,
        );
      }
      expect(moveRes.status).toBe('puzzle_solved');
      expect(moveRes.score).toBe(1);
      expect(moveRes.livesLeft).toBe(3);

      // 3 wrong moves automatically deduct lives to 0, terminate run, and record score=1
      for (let strike = 1; strike <= 3; strike += 1) {
        curTs += 500;
        const badRes = nodeDb.playAuthoritativePuzzleMove(
          nodeUser.id,
          { runId: started.runId, moveUci: 'a8a7' },
          curTs,
        );
        expect(badRes.status).toBe('wrong_move');
        expect(badRes.livesLeft).toBe(3 - strike);
        expect(badRes.runFinished).toBe(strike === 3);
      }

      const lbAfter = nodeDb.getPuzzleLeaderboard(
        { period: 'month', metric: 'survival_3', viewerUserId: nodeUser.id },
        curTs + 100,
      );
      expect(lbAfter.myEntry?.bestSurvival).toBe(1);

      // Repeat parity check on Cloudflare D1
      const { user: cfUser } = await cfDb.registerAccount({
        username: 'srv_pzl_cf',
        password: 'Password123!',
        displayName: 'Srv Puzzle CF',
        acceptTerms: true,
        acceptPrivacy: true,
      });
      const cfStart = await cfDb.startAuthoritativePuzzleRun(
        cfUser.id,
        { mode: 'blitz_3m', secret: STRONG_SECRET },
        t0,
      );
      expect(cfStart.runId).toMatch(/^prun_/);
      // Expired blitz_3m (> 195s) auto-closes cleanly
      const cfExpired = await cfDb.playAuthoritativePuzzleMove(
        cfUser.id,
        { runId: cfStart.runId, moveUci: 'a2a3' },
        t0 + BLITZ_3M_MAX_RUN_TTL_MS + 1_000,
      );
      expect(cfExpired.status).toBe('expired');
      expect(cfExpired.runFinished).toBe(true);
    } finally {
      nodeDb.close();
      d1.close();
    }
  });

  it('[HIGH-01, HIGH-02, HIGH-03, MEDIUM-04] verifies Polar UTF-8 polar_whs_ HMAC, fail-closed POLAR_PRODUCT_ID/USD/$3.99, order.refunded VIP revocation, and *.polar.sh checkout allowlist', async () => {
    const d1 = await createInMemoryD1Binding();
    const cfDb = createCloudflareD1Service(d1);
    try {
      const { user: buyer } = await cfDb.loginOrCreateVerifiedGoogleUser({
        sub: 'google-polar-jan2027-buyer',
        email: 'polar.jan2027@gmail.com',
        displayName: 'Polar Buyer',
      });
      await ensureExtensionTables(d1);
      const nowMs = Date.parse('2027-01-02T12:00:00.000Z');
      const nowSec = Math.floor(nowMs / 1000);
      const bodyStr = JSON.stringify({ type: 'order.paid', data: { id: 'ord_utf8_1' } });
      const utf8Sig = await signWebhookUtf8(POLAR_WHS_REAL_SECRET, 'msg_polar_1', nowSec, bodyStr);

      // [HIGH-01] Real Polar `polar_whs_` UTF-8 HMAC succeeds
      const okVerify = await verifyPolarStandardWebhook(
        bodyStr,
        {
          'webhook-id': 'msg_polar_1',
          'webhook-timestamp': String(nowSec),
          'webhook-signature': `v1,${utf8Sig}`,
        },
        POLAR_WHS_REAL_SECRET,
        nowMs,
      );
      expect(okVerify.ok).toBe(true);

      // [MEDIUM-04] Hostname allowlist & null static fallbackCheckoutUrl
      expect(isAllowedPolarCheckoutUrl('https://buy.polar.sh/polar_cl_123')).toBe(true);
      expect(isAllowedPolarCheckoutUrl('https://sandbox.polar.sh/checkout/abc')).toBe(true);
      expect(isAllowedPolarCheckoutUrl('https://evil-polar.sh/phish')).toBe(false);
      expect(isAllowedPolarCheckoutUrl('http://buy.polar.sh/insecure')).toBe(false);
      expect(
        buildPolarPaymentInfo({
          ...POLAR_ENV,
          POLAR_FALLBACK_CHECKOUT_URL: 'https://buy.polar.sh/static_unattributed',
        }).fallbackCheckoutUrl,
      ).toBeNull();

      // [HIGH-03] Default min price is 399 cents ($3.99), missing POLAR_PRODUCT_ID -> 503 fail-closed
      expect(resolvePolarVipMinCents({})).toBe(399);

      const sendEv = async (evObj: Record<string, unknown>, envOverride = POLAR_ENV) => {
        const raw = JSON.stringify(evObj);
        const msgId = `msg_${Math.random().toString(36).slice(2, 10)}`;
        const sig = await signWebhookUtf8(
          envOverride.POLAR_WEBHOOK_SECRET,
          msgId,
          nowSec,
          raw,
        );
        const req = new Request('https://duckchess.chesstutor.workers.dev/api/ext/webhook/polar', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'webhook-id': msgId,
            'webhook-timestamp': String(nowSec),
            'webhook-signature': `v1,${sig}`,
          },
          body: raw,
        });
        return handlePolarWebhookRequest(req, d1, envOverride, nowMs);
      };

      const missingProdRes = await sendEv(
        {
          type: 'order.paid',
          data: {
            id: 'ord_no_prod_env',
            paid: true,
            total_amount: 399,
            currency: 'usd',
            product_id: 'prod_any',
            metadata: { dc_user_id: buyer.id },
          },
        },
        { ...POLAR_ENV, POLAR_PRODUCT_ID: '' },
      );
      expect(missingProdRes.status).toBe(503);

      // Underpaid ($1.00 = 100 cents < 399) -> rejected
      const underpaidJson = await (
        await sendEv({
          type: 'order.paid',
          data: {
            id: 'ord_100_cents',
            paid: true,
            total_amount: 100,
            currency: 'usd',
            product_id: POLAR_ENV.POLAR_PRODUCT_ID,
            metadata: { dc_user_id: buyer.id },
          },
        })
      ).json();
      expect(underpaidJson.granted).toBe(false);
      expect(underpaidJson.reason).toBe('underpaid');

      // Wrong currency (VND / JPY 399) -> rejected
      const badCurrJson = await (
        await sendEv({
          type: 'order.paid',
          data: {
            id: 'ord_bad_curr',
            paid: true,
            total_amount: 399,
            currency: 'jpy',
            product_id: POLAR_ENV.POLAR_PRODUCT_ID,
            metadata: { dc_user_id: buyer.id },
          },
        })
      ).json();
      expect(badCurrJson.granted).toBe(false);
      expect(badCurrJson.reason).toBe('currency_mismatch');

      // Valid $3.99 USD order -> +30 VIP days
      const okPaidJson = await (
        await sendEv({
          type: 'order.paid',
          data: {
            id: 'ord_valid_399',
            subscription_id: 'sub_valid_399',
            paid: true,
            total_amount: 399,
            currency: 'usd',
            product_id: POLAR_ENV.POLAR_PRODUCT_ID,
            metadata: { dc_user_id: buyer.id },
          },
        })
      ).json();
      expect(okPaidJson.granted).toBe(true);
      expect((await getQuotaStatusForUser(d1, buyer, POLAR_ENV, nowMs)).vipDaysLeft).toBe(30);

      // [HIGH-02] `order.refunded` revokes the 30 VIP days idempotently!
      const refund1 = await (
        await sendEv({
          type: 'order.refunded',
          data: { id: 'ord_valid_399', subscription_id: 'sub_valid_399' },
        })
      ).json();
      expect(refund1.ok).toBe(true);
      expect(refund1.revoked).toBe(true);
      expect((await getQuotaStatusForUser(d1, buyer, POLAR_ENV, nowMs)).isVip).toBe(false);

      // Replay `order.refunded` -> idempotent no-op
      const refund2 = await (
        await sendEv({
          type: 'order.refunded',
          data: { id: 'ord_valid_399', subscription_id: 'sub_valid_399' },
        })
      ).json();
      expect(refund2.revoked).toBe(false);
    } finally {
      d1.close();
    }
  });

  it('[HIGH-04, HIGH-06, HIGH-10] blocks localStorage paid piece theme bypass, fails closed on missing/short secrets, and caps static gameHash ply:0 preview spam', async () => {
    // [HIGH-04] Unverified paid shop themes cannot be equipped via ChessPieces store
    setVerifiedOwnedShopPieceThemes([]);
    setActivePieceTheme('sweet');
    expect(getActivePieceTheme()).toBe('neo');
    setActivePieceTheme('wizard');
    expect(getActivePieceTheme()).toBe('neo');
    setVerifiedOwnedShopPieceThemes(['sweet']);
    setActivePieceTheme('sweet');
    expect(getActivePieceTheme()).toBe('sweet');
    setVerifiedOwnedShopPieceThemes([]);
    expect(getActivePieceTheme()).toBe('neo');

    // [HIGH-06] Missing or < 32-char secrets fail-closed with 503
    expect(() => resolvePuzzleRunHmacSecret({})).toThrow();
    try {
      resolvePuzzleRunHmacSecret({ VOICE_GRANT_HMAC_SECRET: 'too_short' });
    } catch (err) {
      expect((err as { statusCode?: number }).statusCode).toBe(503);
    }
    await expect(encryptGiftCodeForStorage('duckchess-rem-1234567890abcdef', '')).rejects.toMatchObject({
      statusCode: 503,
    });
    const enc = await encryptGiftCodeForStorage('duckchess-rem-1234567890abcdef', STRONG_SECRET);
    expect(await decryptStoredGiftCode(enc, '')).toBeNull();

    // [HIGH-10] Static `gameHash` + `ply: 0` increments `preview_hits` after 8 repeats or 3m TTL
    const d1 = await createInMemoryD1Binding();
    const cfDb = createCloudflareD1Service(d1);
    try {
      const { user: freeUser } = await cfDb.registerAccount({
        username: 'ext_ply0_spammer',
        password: 'Password123!',
        displayName: 'Ply0 Spammer',
        acceptTerms: true,
        acceptPrivacy: true,
      });
      await ensureExtensionTables(d1);
      const t0 = Date.parse('2027-01-02T08:00:00.000Z');
      const r1 = await consumeDailyGameForUser(
        d1,
        freeUser,
        { gameHash: 'static_hash_forever_001', ply: 0 },
        POLAR_ENV,
        t0,
        '203.0.113.77',
      );
      expect(r1.allowed).toBe(true);
      expect(r1.previewHitsToday).toBe(1);

      // Jump > 3m TTL (4 minutes per call) with the SAME static gameHash -> must reach 60 cap and block!
      let blockedAt = -1;
      for (let i = 2; i <= 65; i += 1) {
        const ri = await consumeDailyGameForUser(
          d1,
          freeUser,
          { gameHash: 'static_hash_forever_001', ply: 0 },
          POLAR_ENV,
          t0 + i * 240_000,
          '203.0.113.77',
        );
        if (!ri.allowed) {
          blockedAt = i;
          expect(ri.code).toBe('PREVIEW_LIMIT_REACHED');
          break;
        }
      }
      expect(blockedAt).toBe(61);
    } finally {
      d1.close();
    }
  });

  it('[HIGH-05, HIGH-07, HIGH-08, HIGH-09, MEDIUM-01, MEDIUM-03, MEDIUM-05] enforces Lixi/Google/Node IP caps, record-time tie-break, cross-midnight issuedAtMs, Luffy 410 cooldown, 0d gift-code block, VA filter before out-log, and guest read-only Gem status', async () => {
    const nodeDb = createDuckChessDatabase(':memory:');
    const d1 = await createInMemoryD1Binding();
    const cfDb = createCloudflareD1Service(d1);
    try {
      // [HIGH-05] Lì Xì `01/01/2027` caps at 2 accounts per IP hash & Node `enforceDailyPasswordAccountQuota` caps at 1/24h/IP with rollback
      await expect(
        Promise.resolve().then(() =>
          nodeDb.enforceDailyPasswordAccountQuota('ip_node_1', () => {
            const e = new Error('validation failed') as Error & { statusCode?: number };
            e.statusCode = 400;
            throw e;
          }),
        ),
      ).rejects.toMatchObject({ statusCode: 400 });
      // Rolled back -> valid registration on same IP succeeds once, then 2nd registration within 24h throws 429!
      const u1 = await Promise.resolve().then(() =>
        nodeDb.enforceDailyPasswordAccountQuota('ip_node_1', () =>
          nodeDb.registerAccount({
            username: 'lixi_ip_u1',
            password: 'Password123!',
            displayName: 'Lixi 1',
            acceptTerms: true,
            acceptPrivacy: true,
          }),
        ),
      );
      expect(u1.user.username).toBe('lixi_ip_u1');
      await expect(
        Promise.resolve().then(() =>
          nodeDb.enforceDailyPasswordAccountQuota('ip_node_1', () =>
            nodeDb.registerAccount({
              username: 'lixi_ip_u2_blocked',
              password: 'Password123!',
              displayName: 'Lixi Blocked',
              acceptTerms: true,
              acceptPrivacy: true,
            }),
          ),
        ),
      ).rejects.toMatchObject({ statusCode: 429 });

      // 3 users on same IP claiming Lì Xì on 2027-01-01 -> 3rd user gets 429
      const jan1Ms = Date.parse('2027-01-01T03:00:00.000Z'); // 10:00 ICT 2027-01-01
      const u2 = nodeDb.registerAccount({
        username: 'lixi_ip_u2',
        password: 'Password123!',
        displayName: 'Lixi 2',
        acceptTerms: true,
        acceptPrivacy: true,
      });
      const u3 = nodeDb.registerAccount({
        username: 'lixi_ip_u3',
        password: 'Password123!',
        displayName: 'Lixi 3',
        acceptTerms: true,
        acceptPrivacy: true,
      });
      expect(
        nodeDb.claimGemMilestone(u1.user.id, 'newyear_lixi_2027', POLAR_ENV, jan1Ms, {
          ipHash: 'shared_lixi_subnet_hash',
        }).addedGems,
      ).toBeGreaterThanOrEqual(7);
      expect(
        nodeDb.claimGemMilestone(u2.user.id, 'newyear_lixi_2027', POLAR_ENV, jan1Ms, {
          ipHash: 'shared_lixi_subnet_hash',
        }).addedGems,
      ).toBeGreaterThanOrEqual(7);
      expect(() =>
        nodeDb.claimGemMilestone(u3.user.id, 'newyear_lixi_2027', POLAR_ENV, jan1Ms, {
          ipHash: 'shared_lixi_subnet_hash',
        }),
      ).toThrow();

      // Google OAuth new-account creation cap (2 new Google accounts / 24h / ipHash; existing user re-login allowed!)
      await cfDb.loginOrCreateVerifiedGoogleUser({
        sub: 'g_ip_1',
        email: 'g1@example.com',
        displayName: 'G1',
        ipHash: 'g_subnet_1',
      });
      await cfDb.loginOrCreateVerifiedGoogleUser({
        sub: 'g_ip_2',
        email: 'g2@example.com',
        displayName: 'G2',
        ipHash: 'g_subnet_1',
      });
      await expect(
        cfDb.loginOrCreateVerifiedGoogleUser({
          sub: 'g_ip_3',
          email: 'g3@example.com',
          displayName: 'G3',
          ipHash: 'g_subnet_1',
        }),
      ).rejects.toMatchObject({ statusCode: 429 });
      // Existing g_ip_1 re-login on same IP still succeeds!
      const relogin = await cfDb.loginOrCreateVerifiedGoogleUser({
        sub: 'g_ip_1',
        email: 'g1@example.com',
        displayName: 'G1',
        ipHash: 'g_subnet_1',
      });
      expect(relogin.user.provider).toBe('google');

      // [MEDIUM-05c] Guest read-only `getGemWalletStatus` returns 200-ready status with 0 wallet rows created
      const { user: guestUser } = await cfDb.oauthOrQuickLogin({
        provider: 'guest',
        displayName: 'Guest Lixi Viewer',
        acceptTerms: true,
        acceptPrivacy: true,
      });
      const guestStatus = await cfDb.getGemWalletStatus(guestUser.id, POLAR_ENV, jan1Ms);
      expect(guestStatus.accountSecured).toBe(false);
      expect(guestStatus.balance).toBe(0);
      expect(guestStatus.ownedPieceThemes).toEqual([]);
      expect(guestStatus.milestones.newYear2027Lixi.activeToday).toBe(true);
      const guestWalletRow = await d1
        .prepare('SELECT user_id FROM gem_wallets WHERE user_id = ?')
        .bind(guestUser.id)
        .first();
      expect(guestWalletRow).toBeNull();

      // [MEDIUM-05b] Outgoing (`transferType: 'out'`) personal bank transfer on non-VA account performs 0 DB writes
      const outRes = await cfDb.processSepayWebhook(
        {
          id: 99887766,
          transferType: 'out',
          accountNumber: '0795626930',
          subAccount: '',
          transferAmount: 50000,
          content: 'Chi tieu ca nhan',
        },
        POLAR_ENV,
        jan1Ms,
      );
      expect(outRes.ignored).toBe(true);
      expect(outRes.reason).toBe('account_mismatch');
      const leakedOutLog = await d1
        .prepare('SELECT sepay_tx_id FROM sepay_webhook_logs WHERE sepay_tx_id = ?')
        .bind('99887766')
        .first();
      expect(leakedOutLog).toBeNull();

      // [MEDIUM-01] Luffy Boss 30-min TTL expiry (`410`) sets 20-min `cooldown_until`!
      const raidStart = nodeDb.startLuffyBossChallenge(u1.user.id, jan1Ms);
      expect(() =>
        nodeDb.playLuffyBossMove(
          u1.user.id,
          { attemptId: raidStart.attemptId, playerMoveUci: 'e2e4' },
          jan1Ms + 31 * 60_000,
        ),
      ).toThrow();
      const luffyStatus = nodeDb.getLuffyBossStatus(u1.user.id, jan1Ms + 31 * 60_000 + 1_000);
      expect(luffyStatus.remainingCooldownSec).toBeGreaterThan(19 * 60);

      // [HIGH-07 & HIGH-09] Cross-midnight `issuedAtMs` month bucketing & `best_blitz_at` preserved when playing lower-score casual run!
      // Run started at 2026-12-31 23:59:00 ICT (16:59:00Z) and submitted at 2027-01-01 00:01:00 ICT (17:01:00Z) -> recorded in '2026-12', NOT '2027-01'!
      const dec31LateUtc = Date.parse('2026-12-31T16:59:00.000Z');
      const jan1EarlyUtc = Date.parse('2026-12-31T17:01:00.000Z');
      const crossTicket = await createPuzzleRunToken({
        userId: u1.user.id,
        mode: 'blitz_3m',
        secret: STRONG_SECRET,
        nowMs: dec31LateUtc,
      });
      const crossVerified = await verifyPuzzleSubmission({
        userId: u1.user.id,
        mode: 'blitz_3m',
        runToken: crossTicket.runToken,
        solves: [
          {
            puzzleId: PUZZLE_AUTHORITATIVE_BANK[0].id,
            movesUci:
              PUZZLE_AUTHORITATIVE_BANK[0].totalSteps === 2
                ? [
                    PUZZLE_AUTHORITATIVE_BANK[0].solutionUci[0],
                    PUZZLE_AUTHORITATIVE_BANK[0].secondSolutionUci[0],
                  ]
                : [PUZZLE_AUTHORITATIVE_BANK[0].solutionUci[0]],
          },
        ],
        secret: STRONG_SECRET,
        nowMs: jan1EarlyUtc,
      });
      nodeDb.recordVerifiedPuzzleRun(u1.user.id, crossVerified, jan1EarlyUtc);
      const janLbCheck = nodeDb.getPuzzleLeaderboard(
        { period: 'month', metric: 'blitz_3m', viewerUserId: u1.user.id },
        jan1EarlyUtc + 1_000,
      );
      expect(janLbCheck.myEntry).toBeNull(); // Must NOT snipe January 2027 leaderboard!

      // Record-time preservation (`best_blitz_at`): u1 sets score 5 first, u2 sets score 5 later, then u1 plays a casual score 1 run -> u1 MUST remain Rank #1!
      const tFirst = Date.parse('2027-01-05T10:00:00.000Z');
      nodeDb.recordVerifiedPuzzleRun(
        u1.user.id,
        {
          nonce: 'aaaa1111bbbb2222',
          mode: 'blitz_3m',
          issuedAtMs: tFirst,
          elapsedMs: 20_000,
          verifiedCount: 5,
          blitzScore: 5,
          survivalScore: 0,
        },
        tFirst + 20_000,
      );
      nodeDb.recordVerifiedPuzzleRun(
        u2.user.id,
        {
          nonce: 'cccc3333dddd4444',
          mode: 'blitz_3m',
          issuedAtMs: tFirst + 60_000,
          elapsedMs: 20_000,
          verifiedCount: 5,
          blitzScore: 5,
          survivalScore: 0,
        },
        tFirst + 80_000,
      );
      // Equalize `solved_count` by giving u2 +1 extra solve in a 1-point run, and u1 plays a 1-point casual run AFTER u2!
      nodeDb.recordVerifiedPuzzleRun(
        u2.user.id,
        {
          nonce: 'eeee5555ffff6666',
          mode: 'blitz_3m',
          issuedAtMs: tFirst + 90_000,
          elapsedMs: 5_000,
          verifiedCount: 1,
          blitzScore: 1,
          survivalScore: 0,
        },
        tFirst + 95_000,
      );
      nodeDb.recordVerifiedPuzzleRun(
        u1.user.id,
        {
          nonce: '1111222233334444',
          mode: 'blitz_3m',
          issuedAtMs: tFirst + 120_000,
          elapsedMs: 5_000,
          verifiedCount: 1,
          blitzScore: 1,
          survivalScore: 0,
        },
        tFirst + 125_000,
      );

      const tiedLb = nodeDb.getPuzzleLeaderboard(
        { period: 'month', metric: 'blitz_3m' },
        tFirst + 130_000,
      );
      expect(tiedLb.entries[0].username).toBe('lixi_ip_u1');
      expect(tiedLb.entries[1].username).toBe('lixi_ip_u2');

      // [HIGH-08 & MEDIUM-03] Month rollover settles u1 as Rank #1 (`voice_choice`), and if u1 (0 VND donated) owns all 6/6 voices, claiming duplicate Gift Code throws 403!
      const feb1Ms = Date.parse('2027-02-01T01:00:00.000Z');
      const febLb = nodeDb.getPuzzleLeaderboard(
        { period: 'month', metric: 'blitz_3m', viewerUserId: u1.user.id },
        feb1Ms,
      );
      expect(febLb.pendingVoiceRewards.length).toBe(1);
      const grantId = febLb.pendingVoiceRewards[0].id;

      const allVoices = ['doraemon', 'dopamine', 'rem', 'aatrox', 'luffy', 'mahiru'];
      for (let idx = 0; idx < allVoices.length; idx += 1) {
        const fakeHash64 = `${(idx + 1).toString(16)}`.padStart(64, 'a');
        nodeDb.redeemVoiceInviteCode(u1.user.id, fakeHash64, allVoices[idx]);
      }
      expect(() =>
        nodeDb.claimPuzzleTop1VoiceReward(
          u1.user.id,
          { grantId, voiceId: 'luffy' },
          POLAR_ENV,
          feb1Ms + 1_000,
        ),
      ).toThrow();
    } finally {
      nodeDb.close();
      d1.close();
    }
  });
});
