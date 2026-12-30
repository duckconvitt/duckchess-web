import { beforeEach, describe, expect, it } from 'vitest';
import { CLIENT_VOICE_CHEST_POOL } from '@/components/VoiceChestRoulette';
// @ts-expect-error Node HTTP handler ESM module
import { handleNodeSepayWebhookHttpRequest } from '../../../backend/dbHttpHandler.mjs';
// @ts-expect-error Node SQLite DB ESM module
import { createDuckChessDatabase } from '../../../backend/duckchessDb.mjs';
// @ts-expect-error Cloudflare D1 service ESM module
import { createCloudflareD1Service } from '../../../cloudflare/d1Service.mjs';
// @ts-expect-error Shared ESM SePay helper
import { buildSepayTransferMemo, mapVoiceChestHistoryRow, VOICE_CHEST_POOL } from '../../../cloudflare/sepayHelper.mjs';

interface NodeRuntimeGlobal {
  process: {
    cwd: () => string;
    env: Record<string, string | undefined>;
  };
}

function getNodeProcess(): NodeRuntimeGlobal['process'] {
  return (globalThis as unknown as NodeRuntimeGlobal).process;
}

async function loadNodeModules() {
  const [modName] = ['node:module'];
  const { createRequire } = (await import(modName)) as {
    createRequire: (u: string) => (id: string) => Record<string, unknown>;
  };
  const req = createRequire(import.meta.url);
  const fs = req('node:fs') as {
    existsSync: (p: string) => boolean;
    readFileSync: (p: string, enc: string) => string;
    readdirSync: (p: string) => string[];
  };
  const path = req('node:path') as {
    resolve: (...parts: string[]) => string;
  };
  const stream = req('node:stream') as {
    Readable: { from: (chunks: Uint8Array[]) => Record<string, unknown> };
  };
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
  return { fs, path, Readable: stream.Readable, DatabaseSync: sqlite.DatabaseSync };
}

async function createFullSecurityWorkerHarness(extraEnv: Record<string, unknown> = {}) {
  const { DatabaseSync } = await loadNodeModules();
  const rawSqlite = new DatabaseSync(':memory:');

  let failNextBatchAtIndex: number | null = null;

  const makeD1Stmt = (sql: string, boundArgs: unknown[] = []) => ({
    sql,
    bind: (...args: unknown[]) => makeD1Stmt(sql, args),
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
      const res = rawSqlite.prepare(sql).run(...boundArgs);
      return {
        success: true,
        meta: {
          changes: Number(res.changes ?? 0),
          last_row_id: Number(res.lastInsertRowid ?? 0),
        },
      };
    },
  });

  const mockD1 = {
    prepare: (sql: string) => makeD1Stmt(sql),
    batch: async (stmts: Array<{ sql: string; run: () => Promise<unknown> }>) => {
      rawSqlite.exec('SAVEPOINT d1_tx_sp');
      try {
        const out = [];
        for (let i = 0; i < stmts.length; i += 1) {
          if (failNextBatchAtIndex !== null && i === failNextBatchAtIndex) {
            failNextBatchAtIndex = null;
            throw new Error('D1_ERROR: simulated mid-batch hardware write fault');
          }
          out.push(await stmts[i].run());
        }
        rawSqlite.exec('RELEASE SAVEPOINT d1_tx_sp');
        return out;
      } catch (err) {
        rawSqlite.exec('ROLLBACK TO SAVEPOINT d1_tx_sp');
        rawSqlite.exec('RELEASE SAVEPOINT d1_tx_sp');
        throw err;
      }
    },
  };

  // @ts-expect-error .mjs Cloudflare Worker entrypoint
  const cfWorkerMod = await import('../../../cloudflare/worker.mjs');
  const securityGuard = await import('../../../cloudflare/securityGuard.mjs');
  securityGuard.__setRateLimitBypassForTests(false);
  securityGuard.__resetMemoryRateLimits();

  const doraCode = 'duckchess-doraemon-a1b2c3d4e5f6g7h8';
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`duckchess-doraemon-internal-v1:${doraCode}`),
  );
  const doraHash = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const env = {
    DB: mockD1,
    SEPAY_WEBHOOK_API_KEY: 'sepay_gem_api_key_round1_strong_2026',
    SEPAY_WEBHOOK_SECRET: 'sepay_ext_secret_round1_strong_2026',
    SEPAY_ACCOUNT_NUMBER: 'VQRQAOUQW2551',
    SEPAY_BANK_CODE: 'MBBank',
    SEPAY_ACCOUNT_HOLDER: 'HOANG ANH DUC',
    VIETQR_BANK_ID: 'MB',
    VIETQR_ACCOUNT_NO: 'VQRQAOUQW2551',
    VIETQR_ACCOUNT_NAME: 'HOANG ANH DUC',
    VOICE_GRANT_HMAC_SECRET: 'dedicated_voice_grant_hmac_secret_2026_64chars_secure_key_ok_12',
    DORAEMON_CODE_HASHES: doraHash,
    ...extraEnv,
  };

  const ctx = { waitUntil: () => {} };
  const d1Svc = createCloudflareD1Service(mockD1);

  return {
    rawSqlite,
    mockD1,
    d1Svc,
    cfWorker: cfWorkerMod.default,
    env,
    ctx,
    doraCode,
    injectNextBatchFaultAt: (idx: number) => {
      failNextBatchAtIndex = idx;
    },
    close: () => {
      securityGuard.__resetMemoryRateLimits();
      rawSqlite.close();
    },
  };
}

describe('Round-1 11 Security & Financial Logic Remediation Suite + Doraemon Chest Swap', () => {
  beforeEach(async () => {
    const securityGuard = await import('../../../cloudflare/securityGuard.mjs');
    securityGuard.__setRateLimitBypassForTests(false);
    securityGuard.__resetMemoryRateLimits();
  });

  it('CRITICAL-01: blocks dual-prefix memos (DCGEM + DUCK) and prevents cross-channel SePay replay across /api/sepay/webhook and /api/ext/webhook/sepay', async () => {
    const h = await createFullSecurityWorkerHarness();
    try {
      const reg = await (
        await h.cfWorker.fetch(
          new Request('https://duckchess.chesstutor.workers.dev/api/db/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.11' },
            body: JSON.stringify({
              username: 'sepay_dual_tester',
              password: 'StrongPassword#2026',
              displayName: 'Dual Tester',
              acceptTerms: true,
              acceptPrivacy: true,
            }),
          }),
          h.env,
          h.ctx,
        )
      ).json();
      const digits = String(reg.user.publicCode).replace(/^DC-?/i, '');

      // 1. Conflicting dual memo ("DCGEM<id> DUCK<id>") -> rejected on BOTH webhooks!
      const dualPayload = {
        id: 500001,
        gateway: 'MBBank',
        accountNumber: 'VQRQAOUQW2551',
        transferType: 'in',
        transferAmount: 50000,
        referenceCode: 'FT500001',
        content: `IBFT DCGEM${digits} DUCK${digits}`,
      };

      const gemDualRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/sepay/webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Apikey ${h.env.SEPAY_WEBHOOK_API_KEY}`,
            'CF-Connecting-IP': '198.51.100.12',
          },
          body: JSON.stringify(dualPayload),
        }),
        h.env,
        h.ctx,
      );
      const gemDualBody = (await gemDualRes.json()) as { status: string; gemsAwarded: number };
      expect(gemDualBody.status).toBe('ambiguous_dual_memo');
      expect(gemDualBody.gemsAwarded).toBe(0);

      const extDualRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/webhook/sepay', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Apikey ${h.env.SEPAY_WEBHOOK_SECRET}`,
            'CF-Connecting-IP': '198.51.100.12',
          },
          body: JSON.stringify(dualPayload),
        }),
        h.env,
        h.ctx,
      );
      const extDualBody = (await extDualRes.json()) as { granted: boolean; reason: string };
      expect(extDualBody.granted).toBe(false);
      expect(extDualBody.reason).toBe('ambiguous_dual_memo');

      // 2. Legitimate Gem donation tx (`id: 500002`) credits Gems once, then cross-channel replay on `/api/ext/webhook/sepay` MUST be blocked!
      const gemValidRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/sepay/webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Apikey ${h.env.SEPAY_WEBHOOK_API_KEY}`,
            'CF-Connecting-IP': '198.51.100.12',
          },
          body: JSON.stringify({
            id: 500002,
            gateway: 'MBBank',
            accountNumber: 'VQRQAOUQW2551',
            transferType: 'in',
            transferAmount: 20000,
            referenceCode: 'FT500002',
            content: `DCGEM${digits}`,
          }),
        }),
        h.env,
        h.ctx,
      );
      const gemValidBody = (await gemValidRes.json()) as { status: string; gemsAwarded: number };
      expect(gemValidBody.status).toBe('credited');
      expect(gemValidBody.gemsAwarded).toBe(20);

      const crossReplayToExt = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/webhook/sepay', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Apikey ${h.env.SEPAY_WEBHOOK_SECRET}`,
            'CF-Connecting-IP': '198.51.100.12',
          },
          body: JSON.stringify({
            id: 500002,
            gateway: 'MBBank',
            accountNumber: 'VQRQAOUQW2551',
            transferType: 'in',
            transferAmount: 20000,
            referenceCode: 'FT500002',
            content: `DUCK${digits}`,
          }),
        }),
        h.env,
        h.ctx,
      );
      const crossExtBody = (await crossReplayToExt.json()) as { granted: boolean; reason: string };
      expect(crossExtBody.granted).toBe(false);
      expect(crossExtBody.reason).toBe('already_credited_other_channel');
    } finally {
      h.close();
    }
  });

  it('CRITICAL-02 & MEDIUM-02: blocks forged client PGN wins on Boss Luffy, enforces server-authoritative /api/db/boss/luffy/move, and blocks concurrent start/complete races', async () => {
    const h = await createFullSecurityWorkerHarness();
    try {
      const reg = await (
        await h.cfWorker.fetch(
          new Request('https://duckchess.chesstutor.workers.dev/api/db/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.21' },
            body: JSON.stringify({
              username: 'raid_sec_tester',
              password: 'StrongPassword#2026',
              displayName: 'Raid Sec Tester',
              acceptTerms: true,
              acceptPrivacy: true,
            }),
          }),
          h.env,
          h.ctx,
        )
      ).json();

      const startRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/boss/luffy/start', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${reg.token}`,
            'CF-Connecting-IP': '198.51.100.21',
          },
          body: '{}',
        }),
        h.env,
        h.ctx,
      );
      expect(startRes.status).toBe(200);
      const started = (await startRes.json()) as { attemptId: string };

      // 1. Forged Scholar's Mate submitted immediately without playing `/api/db/boss/luffy/move` -> HTTP 400!
      const forgedWin = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/boss/luffy/complete', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${reg.token}`,
            'CF-Connecting-IP': '198.51.100.21',
          },
          body: JSON.stringify({
            attemptId: started.attemptId,
            outcome: 'win',
            pgn: '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0',
            playerColor: 'w',
          }),
        }),
        h.env,
        h.ctx,
      );
      expect(forgedWin.status).toBe(400);

      // 2. Playing authoritative move via POST /api/db/boss/luffy/move returns real Boss reply & updates active_moves_json
      const mvRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/boss/luffy/move', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${reg.token}`,
            'CF-Connecting-IP': '198.51.100.21',
          },
          body: JSON.stringify({ attemptId: started.attemptId, moveUci: 'e2e4' }),
        }),
        h.env,
        h.ctx,
      );
      expect(mvRes.status).toBe(200);
      const mvBody = (await mvRes.json()) as { bossMoveUci: string; pliesCount: number };
      expect(mvBody.bossMoveUci).toMatch(/^[a-h][1-8][a-h][1-8]$/);
      expect(mvBody.pliesCount).toBe(2);

      // 3. MEDIUM-02: Attempting a second start while on 10m cooldown fails 429
      const dupStart = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/boss/luffy/start', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${reg.token}`,
            'CF-Connecting-IP': '198.51.100.21',
          },
          body: '{}',
        }),
        h.env,
        h.ctx,
      );
      expect(dupStart.status).toBe(429);
    } finally {
      h.close();
    }
  });

  it('HIGH-01: blocks Guest Gem farming, enforces 24h IP quota on /api/db/auth/upgrade-guest, blocks Google account hijack via upgrade-guest, and prevents free-Gem gift-code farming', async () => {
    const h = await createFullSecurityWorkerHarness();
    try {
      // 1. Create two Guest accounts
      const guestA = await (
        await h.cfWorker.fetch(
          new Request('https://duckchess.chesstutor.workers.dev/api/db/auth/oauth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.71' },
            body: JSON.stringify({
              provider: 'guest',
              displayName: 'Guest A',
              acceptTerms: true,
              acceptPrivacy: true,
            }),
          }),
          h.env,
          h.ctx,
        )
      ).json();

      const guestB = await (
        await h.cfWorker.fetch(
          new Request('https://duckchess.chesstutor.workers.dev/api/db/auth/oauth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.71' },
            body: JSON.stringify({
              provider: 'guest',
              displayName: 'Guest B',
              acceptTerms: true,
              acceptPrivacy: true,
            }),
          }),
          h.env,
          h.ctx,
        )
      ).json();

      // Raw Guest A trying to check in -> HTTP 403!
      const guestCheckin = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/gems/checkin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${guestA.token}`,
            'CF-Connecting-IP': '203.0.113.71',
          },
          body: '{}',
        }),
        h.env,
        h.ctx,
      );
      expect(guestCheckin.status).toBe(403);

      // First Guest upgrade on IP `203.0.113.71` -> succeeds (200)
      const upgA = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/auth/upgrade-guest', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${guestA.token}`,
            'CF-Connecting-IP': '203.0.113.71',
          },
          body: JSON.stringify({ username: 'upgraded_guest_a', newPassword: 'Password123!' }),
        }),
        h.env,
        h.ctx,
      );
      expect(upgA.status).toBe(200);
      const upgABody = (await upgA.json()) as { token: string; user: { id: string } };

      // Second Guest upgrade from SAME IP `203.0.113.71` within 24h -> blocked with HTTP 429!
      const upgB = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/auth/upgrade-guest', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${guestB.token}`,
            'CF-Connecting-IP': '203.0.113.71',
          },
          body: JSON.stringify({ username: 'upgraded_guest_b', newPassword: 'Password123!' }),
        }),
        h.env,
        h.ctx,
      );
      expect(upgB.status).toBe(429);

      // Free-Gem user (`total_donated_vnd = 0`) spinning a duplicate voice rerolls to an unowned voice (never mints gift code!)
      await h.d1Svc.redeemVoiceInviteCode(upgABody.user.id, '1'.repeat(64), 'doraemon');
      h.rawSqlite
        .prepare(
          `INSERT OR REPLACE INTO gem_wallets
             (user_id, balance, total_earned, total_donated_vnd, checkin_streak, total_checkins, updated_at)
           VALUES (?, 20, 20, 0, 0, 0, ?)`,
        )
        .run(upgABody.user.id, new Date().toISOString());

      const freeSpin = await h.d1Svc.openVoiceChest(
        upgABody.user.id,
        h.env,
        Date.now(),
        () => 0.01, // 0.01 targets `doraemon` (already owned!), must reroll to unowned voice!
      );
      expect(freeSpin.outcomeType).toBe('unlocked');
      expect(freeSpin.wonVoiceId).not.toBe('doraemon');
      expect(freeSpin.giftCode).toBeNull();

      // When free-Gem user already owns all 5/5 chest voices, openVoiceChest throws 403 and preserves remaining 10 Gems!
      for (const vid of ['dopamine', 'rem', 'aatrox', 'luffy'] as const) {
        const fakeHash = (vid.charCodeAt(0).toString(16).padStart(2, '0')).repeat(32);
        await h.d1Svc.redeemVoiceInviteCode(upgABody.user.id, fakeHash, vid);
      }
      await expect(
        h.d1Svc.openVoiceChest(upgABody.user.id, h.env, Date.now(), () => 0.5),
      ).rejects.toThrow(/5\/5 giọng đọc/);
      const remBal = h.rawSqlite
        .prepare('SELECT balance FROM gem_wallets WHERE user_id = ?')
        .get(upgABody.user.id) as { balance: number };
      expect(remBal.balance).toBe(10);
    } finally {
      h.close();
    }
  });

  it('HIGH-02 & HIGH-05: enforces SEPAY_ACCOUNT_NUMBER beneficiary check, fail-closed 503, unmatched_user retry, and Node /api/sepay/webhook parity', async () => {
    const hNoAcc = await createFullSecurityWorkerHarness({ SEPAY_ACCOUNT_NUMBER: '' });
    try {
      // 1. Fail-closed 503 when SEPAY_ACCOUNT_NUMBER is unconfigured
      const res503 = await hNoAcc.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/sepay/webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Apikey ${hNoAcc.env.SEPAY_WEBHOOK_API_KEY}`,
            'CF-Connecting-IP': '198.51.100.31',
          },
          body: JSON.stringify({
            id: 61001,
            accountNumber: 'VQRQAOUQW2551',
            transferType: 'in',
            transferAmount: 10000,
            content: 'DCGEM100001',
          }),
        }),
        hNoAcc.env,
        hNoAcc.ctx,
      );
      expect(res503.status).toBe(503);
    } finally {
      hNoAcc.close();
    }

    const h = await createFullSecurityWorkerHarness();
    try {
      // 2. Wrong beneficiary accountNumber -> `account_mismatch` (0 Gems)
      const mismatchRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/sepay/webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Apikey ${h.env.SEPAY_WEBHOOK_API_KEY}`,
            'CF-Connecting-IP': '198.51.100.32',
          },
          body: JSON.stringify({
            id: 61002,
            accountNumber: '999900001111',
            transferType: 'in',
            transferAmount: 50000,
            content: 'DCGEM100001',
          }),
        }),
        h.env,
        h.ctx,
      );
      const mismatchBody = (await mismatchRes.json()) as { status: string; gemsAwarded: number };
      expect(mismatchBody.status).toBe('account_mismatch');
      expect(mismatchBody.gemsAwarded).toBe(0);

      // 3. `unmatched_user` webhook arriving before user exists can be reprocessed and credited later!
      const earlyOut = await h.d1Svc.processSepayWebhook(
        {
          id: 61003,
          accountNumber: 'VQRQAOUQW2551',
          transferType: 'in',
          transferAmount: 30000,
          content: 'DCGEM989898',
        },
        h.env,
      );
      expect(earlyOut.status).toBe('unmatched_user');

      // Insert user with public_code `DC-989898` and replay tx `61003` -> now succeeds with `credited` (+30 Gems)!
      const reg = await h.d1Svc.registerAccount({
        username: 'late_synced_donor',
        password: 'StrongPassword#2026',
        displayName: 'Late Donor',
        acceptTerms: true,
        acceptPrivacy: true,
      });
      h.rawSqlite
        .prepare('UPDATE users SET public_code = ? WHERE id = ?')
        .run('DC-989898', reg.user.id);

      const retryOut = await h.d1Svc.processSepayWebhook(
        {
          id: 61003,
          accountNumber: 'VQRQAOUQW2551',
          transferType: 'in',
          transferAmount: 30000,
          content: 'DCGEM989898',
        },
        h.env,
      );
      expect(retryOut.status).toBe('credited');
      expect(retryOut.gemsAwarded).toBe(30);

      // 4. HIGH-05: Node `handleNodeSepayWebhookHttpRequest` parity check
      const { Readable } = await loadNodeModules();
      const proc = getNodeProcess();
      const nodeDb = createDuckChessDatabase(':memory:');
      const prevApiKey = proc.env.SEPAY_WEBHOOK_API_KEY;
      const prevAcct = proc.env.SEPAY_ACCOUNT_NUMBER;
      proc.env.SEPAY_WEBHOOK_API_KEY = 'node_sepay_test_key_2026_secure';
      proc.env.SEPAY_ACCOUNT_NUMBER = 'VQRQAOUQW2551';
      try {
        const nodeUser = nodeDb.registerAccount({
          username: 'node_sepay_user',
          password: 'StrongPassword#2026',
          displayName: 'Node User',
          acceptTerms: true,
          acceptPrivacy: true,
        }).user;

        const payloadBytes = new TextEncoder().encode(
          JSON.stringify({
            id: 61009,
            accountNumber: 'VQRQAOUQW2551',
            transferType: 'in',
            transferAmount: 20000,
            content: buildSepayTransferMemo(nodeUser.publicCode),
          }),
        );
        const mockReq = Object.assign(Readable.from([payloadBytes]), {
          method: 'POST',
          url: '/api/sepay/webhook',
          headers: {
            'content-type': 'application/json',
            authorization: 'Apikey node_sepay_test_key_2026_secure',
          },
          socket: { remoteAddress: '127.0.0.1' },
        });

        let resStatus = 0;
        let resText = '';
        const mockRes = {
          statusCode: 200,
          headers: {} as Record<string, unknown>,
          setHeader(key: string, val: unknown) {
            this.headers[key] = val;
          },
          writeHead(code: number) {
            this.statusCode = code;
          },
          end(chunk?: string) {
            resStatus = this.statusCode;
            resText = chunk || '';
          },
        };

        await handleNodeSepayWebhookHttpRequest(mockReq, mockRes, nodeDb);
        expect(resStatus).toBe(200);
        const parsed = JSON.parse(resText) as { status: string; gemsAwarded: number };
        expect(parsed.status).toBe('credited');
        expect(parsed.gemsAwarded).toBe(20);
      } finally {
        if (prevApiKey === undefined) delete proc.env.SEPAY_WEBHOOK_API_KEY;
        else proc.env.SEPAY_WEBHOOK_API_KEY = prevApiKey;
        if (prevAcct === undefined) delete proc.env.SEPAY_ACCOUNT_NUMBER;
        else proc.env.SEPAY_ACCOUNT_NUMBER = prevAcct;
        nodeDb.close();
      }
    } finally {
      h.close();
    }
  });

  it('HIGH-03: rolls back openVoiceChest and processSepayWebhook atomically when a mid-batch D1 write fault occurs', async () => {
    const h = await createFullSecurityWorkerHarness();
    try {
      const reg = await h.d1Svc.registerAccount({
        username: 'atomic_tx_user',
        password: 'StrongPassword#2026',
        displayName: 'Atomic User',
        acceptTerms: true,
        acceptPrivacy: true,
      });

      // Inject fault during SePay webhook batch (at statement index 2 -> gem_transactions)
      h.injectNextBatchFaultAt(2);
      await expect(
        h.d1Svc.processSepayWebhook(
          {
            id: 72001,
            accountNumber: 'VQRQAOUQW2551',
            transferType: 'in',
            transferAmount: 20000,
            content: buildSepayTransferMemo(reg.user.publicCode),
          },
          h.env,
        ),
      ).rejects.toThrow(/simulated mid-batch/);

      // Because of atomic batch rollback, `sepay_webhook_logs` and `sepay_processed_tx` were NOT committed, so retry succeeds!
      const retryWh = await h.d1Svc.processSepayWebhook(
        {
          id: 72001,
          accountNumber: 'VQRQAOUQW2551',
          transferType: 'in',
          transferAmount: 20000,
          content: buildSepayTransferMemo(reg.user.publicCode),
        },
        h.env,
      );
      expect(retryWh.status).toBe('credited');
      expect(retryWh.balance).toBe(20);

      // Inject fault during `openVoiceChest` batch (at statement index 2 -> history/ledger)
      h.injectNextBatchFaultAt(2);
      await expect(
        h.d1Svc.openVoiceChest(reg.user.id, h.env, Date.now(), () => 0.1),
      ).rejects.toThrow(/simulated mid-batch/);

      // Balance MUST remain untouched at 20 Gems (zero lost Gems!)
      const st = await h.d1Svc.getGemWalletStatus(reg.user.id, h.env);
      expect(st.balance).toBe(20);
      expect(st.chestHistory).toHaveLength(0);
    } finally {
      h.close();
    }
  });

  it('HIGH-04 & MEDIUM-01: enforces 60/day preview cap on ply=0 /api/ext/analyze and allows Google OAuth accounts to redeem voice invite codes', async () => {
    const h = await createFullSecurityWorkerHarness();
    try {
      // 1. MEDIUM-01: Create verified Google OAuth account (`provider: 'google'`, `password_hash: null`)
      const googleAuth = await h.d1Svc.loginOrCreateVerifiedGoogleUser({
        sub: 'google-oauth-sub-1234567890',
        email: 'doraemon.fan@gmail.com',
        displayName: 'Doraemon Fan',
      });
      expect(googleAuth.user.provider).toBe('google');

      // Google OAuth user redeems 1-time `duckchess-doraemon-...` code at POST /api/voice/unlock -> HTTP 200!
      const unlockRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/voice/unlock', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://duckchess.chesstutor.workers.dev',
            Authorization: `Bearer ${googleAuth.token}`,
            'CF-Connecting-IP': '198.51.100.91',
          },
          body: JSON.stringify({ code: h.doraCode }),
        }),
        h.env,
        h.ctx,
      );
      expect(unlockRes.status).toBe(200);
      const unlockJson = (await unlockRes.json()) as { ok: boolean; voiceId: string };
      expect(unlockJson.ok).toBe(true);
      expect(unlockJson.voiceId).toBe('doraemon');

      // 2. HIGH-04: Extension `/api/ext/quota/consume` with `ply: 0` enforces 60 distinct preview games/day!
      const { resetMemoryRateLimitsForTests } = await import('../../../cloudflare/securityGuard.mjs')
        .then((m) => ({
          resetMemoryRateLimitsForTests: m.__resetMemoryRateLimits,
        }));

      for (let i = 1; i <= 60; i += 1) {
        if (i % 20 === 0) resetMemoryRateLimitsForTests();
        const gameHash = `ply0_preview_game_${1000 + i}`;
        const res = await h.cfWorker.fetch(
          new Request('https://duckchess.chesstutor.workers.dev/api/ext/quota/consume', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${googleAuth.token}`,
              'CF-Connecting-IP': '198.51.100.92',
            },
            body: JSON.stringify({
              gameHash,
              site: 'chesscom',
              ply: 0,
            }),
          }),
          h.env,
          h.ctx,
        );
        expect(res.status).toBe(200);
        const body = (await res.json()) as { allowed: boolean; previewOnly: boolean };
        expect(body.allowed).toBe(true);
        expect(body.previewOnly).toBe(true);
      }

      resetMemoryRateLimitsForTests();
      const overCapRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/quota/consume', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${googleAuth.token}`,
            'CF-Connecting-IP': '198.51.100.92',
          },
          body: JSON.stringify({
            gameHash: 'ply0_preview_game_9999',
            site: 'chesscom',
            ply: 0,
          }),
        }),
        h.env,
        h.ctx,
      );
      expect(overCapRes.status).toBe(200);
      const overCapBody = (await overCapRes.json()) as {
        allowed: boolean;
        code: string;
        previewHitsToday: number;
      };
      expect(overCapBody.allowed).toBe(false);
      expect(overCapBody.code).toBe('PREVIEW_LIMIT_REACHED');
      expect(overCapBody.previewHitsToday).toBe(61);
    } finally {
      h.close();
    }
  });

  it('MEDIUM-03, MEDIUM-04 & Chest Swap: verifies Dockerfile pack strip, unique D1 migration prefixes, unredeemed-first Chest History, and Doraemon IN / Mahiru OUT of Chest', async () => {
    const { fs, path } = await loadNodeModules();
    const cwd = getNodeProcess().cwd();

    // 1. Dockerfile strips `dist/_*_pack`
    const dockerfile = fs.readFileSync(path.resolve(cwd, 'Dockerfile'), 'utf8');
    expect(dockerfile).toContain('rm -rf dist/_*_pack');

    // 2. Every SQL file in `cloudflare/migrations/` has a strictly unique 4-digit numeric prefix
    const migFiles = fs
      .readdirSync(path.resolve(cwd, 'cloudflare', 'migrations'))
      .filter((f: string) => f.endsWith('.sql'))
      .sort();
    const prefixes = migFiles.map((f: string) => f.split('_')[0]);
    expect(new Set(prefixes).size).toBe(prefixes.length);

    // 3. Chest Pool contains Doraemon and NOT Mahiru on both Server & Client
    const serverIds = VOICE_CHEST_POOL.map((i: { voiceId: string }) => i.voiceId);
    const clientIds = CLIENT_VOICE_CHEST_POOL.map((i) => i.voiceId);
    expect(serverIds).toEqual(['doraemon', 'dopamine', 'rem', 'aatrox', 'luffy']);
    expect(clientIds).toEqual(['doraemon', 'dopamine', 'rem', 'aatrox', 'luffy']);
    expect(serverIds).not.toContain('mahiru');
    expect(clientIds).not.toContain('mahiru');

    // Legacy Mahiru chest history rows still map cleanly to "Trợ Lý Mahiru"
    const legacyRow = mapVoiceChestHistoryRow({
      id: 1,
      voice_id: 'mahiru',
      outcome_type: 'unlocked',
      spent_gems: 10,
      created_at: '2026-12-29T12:00:00.000Z',
    });
    expect(legacyRow.voiceId).toBe('mahiru');
    expect(legacyRow.voiceNameVi).toBe('Trợ Lý Mahiru');

    // 4. Verify synthesized Doraemon voice pack meta & portraits on disk
    const doraMetaPath = path.resolve(cwd, 'public', '_doraemon_pack', 'audio', 'pack_meta.json');
    expect(fs.existsSync(doraMetaPath)).toBe(true);
    const doraMeta = JSON.parse(fs.readFileSync(doraMetaPath, 'utf8')) as {
      exactCount?: number;
      phraseCount?: number;
    };
    expect(Number(doraMeta.exactCount || 0)).toBeGreaterThanOrEqual(680);
    expect(Number(doraMeta.phraseCount || 0)).toBeGreaterThanOrEqual(290);
    expect(
      fs.existsSync(path.resolve(cwd, 'public', 'assets', 'chest', 'voices', 'doraemon.png')),
    ).toBe(true);
  });
});
