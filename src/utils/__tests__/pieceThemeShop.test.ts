import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { computePieceSpawnSchedule, isAnimatedShopPieceTheme } from '@/components/InteractiveBoard';
import { PIECE_THEMES } from '@/shared/constants';
import { coalesceSpawnImpactOffsets } from '@/utils/chessSounds';
// @ts-expect-error Node SQLite DB ESM module
import { createDuckChessDatabase } from '../../../backend/duckchessDb.mjs';
// @ts-expect-error Cloudflare D1 service ESM module
import { createCloudflareD1Service } from '../../../cloudflare/d1Service.mjs';
// @ts-expect-error Shared SePay & Shop catalog ESM module
import { buildSepayTransferMemo, getShopPieceThemeSpec, PIECE_THEME_SHOP_COST_GEMS, SHOP_PIECE_THEMES_CATALOG } from '../../../cloudflare/sepayHelper.mjs';
// @ts-expect-error Cloudflare Worker entrypoint ESM module
import worker from '../../../cloudflare/worker.mjs';

const ALL_PIECE_FILES = [
  'wk.png',
  'wq.png',
  'wr.png',
  'wb.png',
  'wn.png',
  'wp.png',
  'bk.png',
  'bq.png',
  'br.png',
  'bb.png',
  'bn.png',
  'bp.png',
  'logo.png',
];

const TEST_ENV = {
  SEPAY_ACCOUNT_NUMBER: 'VQRQAOUQW2551',
  SEPAY_BANK_CODE: 'MBBank',
  SEPAY_ACCOUNT_HOLDER: 'HOANG ANH DUC',
  SEPAY_WEBHOOK_API_KEY: 'test_sepay_shop_webhook_api_key_2026_ok',
  VOICE_GRANT_HMAC_SECRET: 'test_voice_grant_hmac_secret_shop_2026_32b',
};

async function loadNodeHelpers() {
  const [modName] = ['node:module'];
  const { createRequire } = (await import(modName)) as {
    createRequire: (u: string) => (id: string) => Record<string, unknown>;
  };
  const req = createRequire(import.meta.url);
  const fs = req('node:fs') as {
    existsSync: (p: string) => boolean;
    readFileSync: (p: string) => Uint8Array;
  };
  const path = req('node:path') as {
    resolve: (...parts: string[]) => string;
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
  return { fs, path, DatabaseSync: sqlite.DatabaseSync };
}

async function createMockD1Binding() {
  const { DatabaseSync } = await loadNodeHelpers();
  const rawSqlite = new DatabaseSync(':memory:');

  const makeStmt = (sql: string, boundArgs: unknown[] = []) => ({
    sql,
    boundArgs,
    bind: (...args: unknown[]) => makeStmt(sql, args),
    first: async () => rawSqlite.prepare(sql).get(...boundArgs) ?? null,
    all: async () => ({
      results: rawSqlite.prepare(sql).all(...boundArgs),
      success: true,
      meta: {},
    }),
    run: async () => {
      const info = rawSqlite.prepare(sql).run(...boundArgs);
      return {
        success: true,
        meta: {
          changes: Number(info.changes ?? 0),
          last_row_id: Number(info.lastInsertRowid ?? 0),
        },
      };
    },
  });

  const d1 = {
    prepare: (sql: string) => makeStmt(sql),
    batch: async (stmts: Array<ReturnType<typeof makeStmt>>) => {
      rawSqlite.exec('BEGIN IMMEDIATE');
      try {
        const out = [];
        for (const st of stmts) {
          const info = rawSqlite.prepare(st.sql).run(...st.boundArgs);
          out.push({
            success: true,
            meta: {
              changes: Number(info.changes ?? 0),
              last_row_id: Number(info.lastInsertRowid ?? 0),
            },
          });
        }
        rawSqlite.exec('COMMIT');
        return out;
      } catch (err) {
        try {
          rawSqlite.exec('ROLLBACK');
        } catch {
          // ignore
        }
        throw err;
      }
    },
    close: () => rawSqlite.close(),
  };

  return d1;
}

describe('Piece Theme Cosmetic Shop (Bánh Ngọt & Phù Thuỷ — 10 Gems)', () => {
  it('ships all 24 piece PNGs, 2 theme badges, and Shop icon with valid PNG headers', async () => {
    const { fs, path } = await loadNodeHelpers();
    const cwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();

    expect(PIECE_THEME_SHOP_COST_GEMS).toBe(10);
    expect(SHOP_PIECE_THEMES_CATALOG).toEqual([
      { themeId: 'sweet', nameVi: 'Bánh Ngọt', costGems: 10 },
      { themeId: 'wizard', nameVi: 'Phù Thuỷ', costGems: 10 },
    ]);
    expect(PIECE_THEMES.sweet.labelVi).toBe('Bánh Ngọt');
    expect(PIECE_THEMES.sweet.shopPriceGems).toBe(10);
    expect(PIECE_THEMES.sweet.autoBoardTheme).toBe('lichess');
    expect(PIECE_THEMES.wizard.labelVi).toBe('Phù Thuỷ');
    expect(PIECE_THEMES.wizard.shopPriceGems).toBe(10);
    expect(PIECE_THEMES.wizard.autoBoardTheme).toBe('ice');

    for (const themeDir of ['sweet', 'wizard']) {
      for (const fileName of ALL_PIECE_FILES) {
        const abs = path.resolve(cwd, 'public', 'pieces', themeDir, fileName);
        expect(fs.existsSync(abs), `Missing ${themeDir}/${fileName}`).toBe(true);
        const bytes = fs.readFileSync(abs);
        expect(bytes.byteLength).toBeGreaterThan(2000);
        // PNG magic signature: 89 50 4E 47
        expect([bytes[0], bytes[1], bytes[2], bytes[3]]).toEqual([0x89, 0x50, 0x4e, 0x47]);
      }
    }

    const shopPng = path.resolve(cwd, 'public', 'assets', 'icons', 'shop-store.png');
    const shopSvg = path.resolve(cwd, 'public', 'assets', 'icons', 'shop-store.svg');
    expect(fs.existsSync(shopPng)).toBe(true);
    expect(fs.existsSync(shopSvg)).toBe(true);
    expect(fs.readFileSync(shopPng).byteLength).toBeGreaterThan(2000);
  });

  it('enforces guest security, 10-Gem deduction, ledger entry, and idempotent ownership on Node SQLite', () => {
    const db = createDuckChessDatabase(':memory:');
    try {
      expect(getShopPieceThemeSpec('sweet')?.costGems).toBe(10);
      expect(getShopPieceThemeSpec('wizard')?.costGems).toBe(10);
      expect(getShopPieceThemeSpec('neo')).toBeNull();

      // 1. Unsecured guest cannot purchase from Shop
      const { user: guest } = db.oauthOrQuickLogin({
        provider: 'guest',
        displayName: 'Khách Shop',
        acceptTerms: true,
        acceptPrivacy: true,
      });
      expect(() => db.purchasePieceTheme(guest.id, 'sweet', TEST_ENV)).toThrow(/mật khẩu|Google/i);

      // 2. Registered user starts at 0 Gems -> rejected cleanly
      const { user: player } = db.registerAccount({
        username: 'shop_tester_vn',
        password: 'StrongPassword123!',
        displayName: 'Kỳ Thủ Shop',
        acceptTerms: true,
        acceptPrivacy: true,
      });

      expect(() => db.purchasePieceTheme(player.id, 'invalid_theme', TEST_ENV)).toThrow(
        /không tồn tại/i,
      );
      expect(() => db.purchasePieceTheme(player.id, 'sweet', TEST_ENV)).toThrow(/cần đủ 10 Gems/i);

      // 3. Credit 25 Gems via verified SePay donation (25,000 VND)
      const creditRes = db.processSepayWebhook(
        {
          id: 'tx_shop_node_001',
          gateway: 'MBBank',
          transactionDate: '2026-12-31 04:00:00',
          accountNumber: TEST_ENV.SEPAY_ACCOUNT_NUMBER,
          transferType: 'in',
          transferAmount: 25_000,
          referenceCode: 'FT26365001',
          content: `Ung ho ${buildSepayTransferMemo(player.publicCode)}`,
        },
        TEST_ENV,
      );
      expect(creditRes.gemsAwarded).toBe(25);

      // 4. Buy 'sweet' (Bánh Ngọt) -> -10 Gems -> balance 15
      const buySweet = db.purchasePieceTheme(player.id, 'sweet', TEST_ENV);
      expect(buySweet.alreadyOwned).toBe(false);
      expect(buySweet.spentGems).toBe(10);
      expect(buySweet.ownedPieceThemes).toEqual(['sweet']);
      expect(buySweet.status.balance).toBe(15);
      expect(buySweet.status.recentTransactions[0].kind).toBe('shop_piece_theme');
      expect(buySweet.status.recentTransactions[0].deltaGems).toBe(-10);

      // 5. Repeat purchase of 'sweet' -> idempotent 0 Gems deducted -> balance stays 15
      const repeatSweet = db.purchasePieceTheme(player.id, 'sweet', TEST_ENV);
      expect(repeatSweet.alreadyOwned).toBe(true);
      expect(repeatSweet.spentGems).toBe(0);
      expect(repeatSweet.status.balance).toBe(15);

      // 6. Buy 'wizard' (Phù Thuỷ) -> -10 Gems -> balance 5, owns both!
      const buyWizard = db.purchasePieceTheme(player.id, 'wizard', TEST_ENV);
      expect(buyWizard.alreadyOwned).toBe(false);
      expect(buyWizard.spentGems).toBe(10);
      expect(buyWizard.ownedPieceThemes).toEqual(['sweet', 'wizard']);
      expect(buyWizard.status.balance).toBe(5);
    } finally {
      db.close();
    }
  });

  it('enforces auth, 10-Gem atomic deduction, and idempotency via Cloudflare Worker POST /api/db/gems/buy-piece-theme', async () => {
    const mockD1 = await createMockD1Binding();
    try {
      const d1Svc = createCloudflareD1Service(mockD1);
      const env = { ...TEST_ENV, DB: mockD1 };

      // 1. Unauthenticated request -> 401
      const unauthRes = await worker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/gems/buy-piece-theme', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.71' },
          body: JSON.stringify({ themeId: 'sweet' }),
        }),
        env,
        {},
      );
      expect(unauthRes.status).toBe(401);

      // 2. Register user & credit 12 Gems
      const reg = await d1Svc.registerAccount({
        username: 'cf_shop_buyer',
        password: 'StrongPassword123!',
        displayName: 'CF Shop Buyer',
        acceptTerms: true,
        acceptPrivacy: true,
      });

      await d1Svc.processSepayWebhook(
        {
          id: 'tx_shop_cf_001',
          gateway: 'MBBank',
          transactionDate: '2026-12-31 04:05:00',
          accountNumber: TEST_ENV.SEPAY_ACCOUNT_NUMBER,
          transferType: 'in',
          transferAmount: 12_000,
          referenceCode: 'FT26365002',
          content: `Ung ho ${buildSepayTransferMemo(reg.user.publicCode)}`,
        },
        env,
      );

      // 3. Buy 'wizard' (Phù Thuỷ) over HTTP -> 200 OK, balance 12 -> 2
      const buyWizardRes = await worker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/gems/buy-piece-theme', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${reg.token}`,
            'CF-Connecting-IP': '203.0.113.72',
          },
          body: JSON.stringify({ themeId: 'wizard' }),
        }),
        env,
        {},
      );
      expect(buyWizardRes.status).toBe(200);
      const buyWizardJson = (await buyWizardRes.json()) as {
        ok: boolean;
        alreadyOwned: boolean;
        spentGems: number;
        ownedPieceThemes: string[];
        status: { balance: number; ownedPieceThemes: string[] };
      };
      expect(buyWizardJson.ok).toBe(true);
      expect(buyWizardJson.alreadyOwned).toBe(false);
      expect(buyWizardJson.spentGems).toBe(10);
      expect(buyWizardJson.ownedPieceThemes).toEqual(['wizard']);
      expect(buyWizardJson.status.balance).toBe(2);

      // 4. Re-buying 'wizard' -> 200 OK idempotent (0 Gems spent, balance still 2)
      const reBuyRes = await worker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/gems/buy-piece-theme', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${reg.token}`,
            'CF-Connecting-IP': '203.0.113.72',
          },
          body: JSON.stringify({ themeId: 'wizard' }),
        }),
        env,
        {},
      );
      expect(reBuyRes.status).toBe(200);
      const reBuyJson = (await reBuyRes.json()) as {
        alreadyOwned: boolean;
        spentGems: number;
        status: { balance: number };
      };
      expect(reBuyJson.alreadyOwned).toBe(true);
      expect(reBuyJson.spentGems).toBe(0);
      expect(reBuyJson.status.balance).toBe(2);

      // 5. Buying 'sweet' with only 2 Gems -> 400 insufficient balance, balance remains 2
      const failSweetRes = await worker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/db/gems/buy-piece-theme', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${reg.token}`,
            'CF-Connecting-IP': '203.0.113.72',
          },
          body: JSON.stringify({ themeId: 'sweet' }),
        }),
        env,
        {},
      );
      expect(failSweetRes.status).toBe(400);
      const stAfter = await d1Svc.getGemWalletStatus(reg.user.id, env);
      expect(stAfter.balance).toBe(2);
      expect(stAfter.ownedPieceThemes).toEqual(['wizard']);
    } finally {
      mockD1.close();
    }
  });

  it('computes Chess-in-the-Park diagonal piece spawn wave & coalesced pop-tok audio exclusively for sweet & wizard', () => {
    expect(isAnimatedShopPieceTheme('sweet')).toBe(true);
    expect(isAnimatedShopPieceTheme('wizard')).toBe(true);
    expect(isAnimatedShopPieceTheme('neo')).toBe(false);
    expect(isAnimatedShopPieceTheme('wood')).toBe(false);
    expect(isAnimatedShopPieceTheme(null)).toBe(false);

    const startFen = new Chess().fen();
    const whiteWave = computePieceSpawnSchedule(startFen, 'white');
    expect(whiteWave).toHaveLength(32);
    // Starts at bottom-left a1 (delay 0ms), followed by a2 & b1, sweeping monotonically up to <= 700ms
    expect(whiteWave[0]).toEqual({ sq: 'a1', delayMs: 0 });
    expect(whiteWave.slice(1, 3).map((x) => x.sq)).toEqual(['a2', 'b1']);
    for (let i = 1; i < whiteWave.length; i++) {
      expect(whiteWave[i].delayMs).toBeGreaterThanOrEqual(whiteWave[i - 1].delayMs);
    }
    const maxDelayMs = whiteWave[whiteWave.length - 1].delayMs;
    expect(maxDelayMs).toBeGreaterThanOrEqual(550);
    expect(maxDelayMs).toBeLessThanOrEqual(700);

    // Flipped board ('black' orientation) starts at bottom-left h8 (delay 0ms)
    const blackWave = computePieceSpawnSchedule(startFen, 'black');
    expect(blackWave).toHaveLength(32);
    expect(blackWave[0]).toEqual({ sq: 'h8', delayMs: 0 });

    // Coalescing 32 piece landings at >= 36ms spacing produces ~14-17 distinct crisp pop-tok taps
    const rawImpactsSec = whiteWave.map((item) => (item.delayMs + 108) / 1000);
    const taps = coalesceSpawnImpactOffsets(rawImpactsSec, 0.036);
    expect(taps.length).toBeGreaterThanOrEqual(13);
    expect(taps.length).toBeLessThanOrEqual(18);
    for (let i = 1; i < taps.length; i++) {
      expect(taps[i] - taps[i - 1]).toBeGreaterThanOrEqual(0.035999);
    }
  });
});
