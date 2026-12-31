import { describe, expect, it } from 'vitest';
// @ts-expect-error Node SQLite DB ESM module
import { createDuckChessDatabase } from '../../../backend/duckchessDb.mjs';
// @ts-expect-error Cloudflare D1 service ESM module
import { createCloudflareD1Service } from '../../../cloudflare/d1Service.mjs';
// @ts-expect-error Shared SePay & New Year Lì Xì constants ESM module
import { NEW_YEAR_2027_LIXI_DATE_VN, NEW_YEAR_2027_LIXI_MAX_GEMS, NEW_YEAR_2027_LIXI_MIN_GEMS, rollNewYear2027LixiGems } from '../../../cloudflare/sepayHelper.mjs';

const TEST_ENV = {
  SEPAY_ACCOUNT_NUMBER: 'VQRQAOUQW2551',
  SEPAY_BANK_CODE: 'MBBank',
  SEPAY_ACCOUNT_HOLDER: 'HOANG ANH DUC',
  SEPAY_WEBHOOK_API_KEY: 'test_sepay_lixi_webhook_api_key_2027_ok',
  VOICE_GRANT_HMAC_SECRET: 'test_voice_grant_hmac_secret_lixi_2027_32b',
};

async function loadNodeHelpers() {
  const [modName] = ['node:module'];
  const { createRequire } = (await import(modName)) as {
    createRequire: (u: string) => (id: string) => Record<string, unknown>;
  };
  const req = createRequire(import.meta.url);
  const fs = req('node:fs') as {
    existsSync: (p: string) => boolean;
    statSync: (p: string) => { size: number };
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

  return {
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
}

describe('New Year 01/01/2027 Lì Xì Login Gift (Random 7–17 Gems, BGM & MIT Firework SFX)', () => {
  it('ships tet_bgm.mp3 + 3 MIT firework explosion MP3s and rolls random integers strictly in [7..17]', async () => {
    const { fs, path } = await loadNodeHelpers();
    const cwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();

    expect(NEW_YEAR_2027_LIXI_DATE_VN).toBe('2027-01-01');
    expect(NEW_YEAR_2027_LIXI_MIN_GEMS).toBe(7);
    expect(NEW_YEAR_2027_LIXI_MAX_GEMS).toBe(17);

    expect(rollNewYear2027LixiGems(() => 0)).toBe(7);
    expect(rollNewYear2027LixiGems(() => 0.5)).toBe(12);
    expect(rollNewYear2027LixiGems(() => 0.999999)).toBe(17);

    for (let i = 0; i < 200; i += 1) {
      const rolled = rollNewYear2027LixiGems();
      expect(Number.isInteger(rolled)).toBe(true);
      expect(rolled).toBeGreaterThanOrEqual(7);
      expect(rolled).toBeLessThanOrEqual(17);
    }

    const bgmAbs = path.resolve(cwd, 'public', 'assets', 'sfx', 'newyear', 'tet_bgm.mp3');
    expect(fs.existsSync(bgmAbs)).toBe(true);
    expect(fs.statSync(bgmAbs).size).toBeGreaterThan(3_000_000);

    for (const file of ['explosion0.mp3', 'explosion1.mp3', 'explosion2.mp3']) {
      const abs = path.resolve(cwd, 'public', 'assets', 'sfx', 'newyear', file);
      expect(fs.existsSync(abs), `Missing ${file}`).toBe(true);
      expect(fs.statSync(abs).size).toBeGreaterThan(25_000);
    }
  });

  it('enforces exact 01/01/2027 Vietnam UTC+7 window, guest protection, and anti-reroll idempotency (7–17 Gems) on Node SQLite', () => {
    const db = createDuckChessDatabase(':memory:');
    try {
      const beforeNewYearVnMs = Date.parse('2026-12-31T16:59:59.000Z'); // 23:59:59 Dec 31 VN
      const onNewYearDayVnMs = Date.parse('2026-12-31T17:00:05.000Z'); // 00:00:05 Jan 01, 2027 VN
      const afterNewYearDayVnMs = Date.parse('2027-01-01T17:00:05.000Z'); // 00:00:05 Jan 02, 2027 VN

      const { user: guest } = db.oauthOrQuickLogin({
        provider: 'guest',
        displayName: 'Khách Lì Xì',
        acceptTerms: true,
        acceptPrivacy: true,
      });
      expect(() =>
        db.claimGemMilestone(guest.id, 'newyear_lixi_2027', TEST_ENV, onNewYearDayVnMs),
      ).toThrow(/mật khẩu|Google/i);

      const { user: player } = db.registerAccount({
        username: 'lixi_2027_player',
        password: 'StrongPassword123!',
        displayName: 'Kỳ Thủ Năm Mới',
        acceptTerms: true,
        acceptPrivacy: true,
      });

      // 1. Before 01/01/2027 VN -> activeToday false & rejected
      const stBefore = db.getGemWalletStatus(player.id, TEST_ENV, beforeNewYearVnMs);
      expect(stBefore.milestones.newYear2027Lixi.activeToday).toBe(false);
      expect(() =>
        db.claimGemMilestone(player.id, 'newyear_lixi_2027', TEST_ENV, beforeNewYearVnMs),
      ).toThrow(/01\/01\/2027/);

      // 2. On 01/01/2027 VN -> activeToday true, hidden range (no minGems/maxGems leaked), deterministic roll 0.5 -> 12 Gems
      const stDuring = db.getGemWalletStatus(player.id, TEST_ENV, onNewYearDayVnMs);
      expect(stDuring.milestones.newYear2027Lixi).toEqual({
        eventDateVn: '2027-01-01',
        activeToday: true,
        eligible: true,
        claimed: false,
        claimedGems: null,
      });

      const claim1 = db.claimGemMilestone(
        player.id,
        'newyear_lixi_2027',
        TEST_ENV,
        onNewYearDayVnMs,
        () => 0.5, // -> 12 Gems
      );
      expect(claim1.newlyClaimed).toBe(true);
      expect(claim1.addedGems).toBe(12);
      expect(claim1.status.balance).toBe(12);
      expect(claim1.status.milestones.newYear2027Lixi.claimed).toBe(true);
      expect(claim1.status.milestones.newYear2027Lixi.claimedGems).toBe(12);
      expect(claim1.status.recentTransactions[0].kind).toBe('new_year_lixi');

      // 3. Duplicate claim attempting to reroll 17 Gems (`() => 0.99`) -> idempotent 0 extra Gems, keeps 12!
      const claim2 = db.claimGemMilestone(
        player.id,
        'newyear_lixi_2027',
        TEST_ENV,
        onNewYearDayVnMs + 5000,
        () => 0.99,
      );
      expect(claim2.newlyClaimed).toBe(false);
      expect(claim2.addedGems).toBe(0);
      expect(claim2.status.balance).toBe(12);
      expect(claim2.status.milestones.newYear2027Lixi.claimedGems).toBe(12);

      // 4. Another player after 01/01/2027 ends -> rejected
      const { user: latePlayer } = db.registerAccount({
        username: 'late_2027_player',
        password: 'StrongPassword123!',
        displayName: 'Kỳ Thủ Ngày 2',
        acceptTerms: true,
        acceptPrivacy: true,
      });
      expect(() =>
        db.claimGemMilestone(latePlayer.id, 'newyear_lixi_2027', TEST_ENV, afterNewYearDayVnMs),
      ).toThrow(/01\/01\/2027/);
    } finally {
      db.close();
    }
  });

  it('matches identical 01/01/2027 random 7–17 Gems Lì Xì rules on Cloudflare D1 service', async () => {
    const mockD1 = await createMockD1Binding();
    try {
      const d1Svc = createCloudflareD1Service(mockD1);
      const onNewYearDayVnMs = Date.parse('2027-01-01T02:30:00.000Z'); // 09:30:00 Jan 01, 2027 VN
      const afterNewYearDayVnMs = Date.parse('2027-01-01T18:00:00.000Z'); // 01:00:00 Jan 02, 2027 VN

      const reg = await d1Svc.registerAccount({
        username: 'cf_lixi_player',
        password: 'StrongPassword123!',
        displayName: 'CF Lì Xì 2027',
        acceptTerms: true,
        acceptPrivacy: true,
      });

      await expect(
        d1Svc.claimGemMilestone(reg.user.id, 'newyear_lixi_2027', TEST_ENV, afterNewYearDayVnMs),
      ).rejects.toThrow(/01\/01\/2027/);

      const claim = await d1Svc.claimGemMilestone(
        reg.user.id,
        'newyear_lixi_2027',
        TEST_ENV,
        onNewYearDayVnMs,
        () => 0.99, // -> 17 Gems
      );
      expect(claim.newlyClaimed).toBe(true);
      expect(claim.addedGems).toBe(17);
      expect(claim.status.balance).toBe(17);
      expect(claim.status.milestones.newYear2027Lixi.claimed).toBe(true);
      expect(claim.status.milestones.newYear2027Lixi.claimedGems).toBe(17);

      const repeat = await d1Svc.claimGemMilestone(
        reg.user.id,
        'newyear_lixi_2027',
        TEST_ENV,
        onNewYearDayVnMs + 1000,
        () => 0.0,
      );
      expect(repeat.newlyClaimed).toBe(false);
      expect(repeat.addedGems).toBe(0);
      expect(repeat.status.balance).toBe(17);
      expect(repeat.status.milestones.newYear2027Lixi.claimedGems).toBe(17);
    } finally {
      mockD1.close();
    }
  });
});
