import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const CONTRACT_PUBLIC_SPKI_B64 =
  'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEKnnHovzckxaMUUiD5H1AJdTjFIXIptoLu2saIB0Y7bfCp9hDFcBBSDxM1dM0yTnx1Fkvnr/ww3jn/9ssA1mWTA==';
const LOCAL_SECRETS_FILE = 'c:\\hoanganhduc\\app_dalam\\chess\\.secrets\\apk-vip-ecdsa.json';

interface NodeBufferLike extends Uint8Array {
  equals(other: Uint8Array): boolean;
  toString(encoding?: string): string;
}

interface NodeTestApis {
  NodeBuffer: {
    from(input: string | Uint8Array, encoding?: string): NodeBufferLike;
  };
  nodeCrypto: {
    generateKeyPairSync(
      type: 'ec',
      options: { namedCurve: string },
    ): {
      publicKey: { export(opts: { format: 'der'; type: 'spki' }): NodeBufferLike };
      privateKey: { export(opts: { format: 'jwk' }): Record<string, unknown> };
    };
    verify(
      algorithm: string,
      data: Uint8Array,
      key: {
        key: Uint8Array;
        format: 'der';
        type: 'spki';
        dsaEncoding: 'der';
      },
      signature: Uint8Array,
    ): boolean;
  };
  nodeFs: {
    existsSync(p: string): boolean;
    readFileSync(p: string | URL, encoding: 'utf-8'): string;
  };
}

let cachedNodeApisPromise: Promise<NodeTestApis> | null = null;

async function getNodeTestApis(): Promise<NodeTestApis> {
  if (!cachedNodeApisPromise) {
    cachedNodeApisPromise = (async () => {
      const [cryptoMod, fsMod, bufMod] = ['node:crypto', 'node:fs', 'node:buffer'];
      const [c, f, b] = await Promise.all([
        import(cryptoMod),
        import(fsMod),
        import(bufMod),
      ]);
      return {
        nodeCrypto: (c.default ?? c) as NodeTestApis['nodeCrypto'],
        nodeFs: (f.default ?? f) as NodeTestApis['nodeFs'],
        NodeBuffer: (b.Buffer ?? b.default?.Buffer) as NodeTestApis['NodeBuffer'],
      };
    })();
  }
  return cachedNodeApisPromise;
}

let cachedEphemeralKeys: { privJwkJson: string; pubSpkiDer: NodeBufferLike } | null = null;

async function getEphemeralEcdsaP256Fixtures() {
  if (!cachedEphemeralKeys) {
    const { nodeCrypto } = await getNodeTestApis();
    const { publicKey, privateKey } = nodeCrypto.generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
    });
    cachedEphemeralKeys = {
      privJwkJson: JSON.stringify(privateKey.export({ format: 'jwk' })),
      pubSpkiDer: publicKey.export({ format: 'der', type: 'spki' }),
    };
  }
  return cachedEphemeralKeys;
}

async function verifyLeaseSignatureNode(
  pubSpkiDer: Uint8Array,
  canonicalLeaseMsg: string,
  leaseSigDerB64: string,
): Promise<boolean> {
  const { nodeCrypto, NodeBuffer } = await getNodeTestApis();
  return nodeCrypto.verify(
    'sha256',
    NodeBuffer.from(canonicalLeaseMsg, 'utf-8'),
    {
      key: pubSpkiDer,
      format: 'der',
      type: 'spki',
      dsaEncoding: 'der',
    },
    NodeBuffer.from(leaseSigDerB64, 'base64'),
  );
}

function makeHex64(seedByte: string): string {
  return seedByte.toLowerCase().repeat(64).slice(0, 64);
}

async function createApkVipWorkerHarness(extraEnv: Record<string, unknown> = {}) {
  const [{ nodeFs, NodeBuffer }, ephemeralKeys] = await Promise.all([
    getNodeTestApis(),
    getEphemeralEcdsaP256Fixtures(),
  ]);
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

  // Apply migration 0018 SQL directly to confirm 100% SQL compatibility
  const migration0018Sql = nodeFs.readFileSync(
    new URL('../../cloudflare/migrations/0018_apk_zero_login_vip.sql', import.meta.url),
    'utf-8',
  );
  rawSqlite.exec(migration0018Sql);

  const makeD1Stmt = (sql: string, boundArgs: unknown[] = []) => ({
    sql,
    boundArgs,
    bind: (...args: unknown[]) => makeD1Stmt(sql, args),
    first: async () => rawSqlite.prepare(sql).get(...boundArgs) ?? null,
    all: async () => ({ results: rawSqlite.prepare(sql).all(...boundArgs) }),
    run: async () => {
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
      rawSqlite.exec('SAVEPOINT d1_apk_sp');
      try {
        const out = [];
        for (let i = 0; i < stmts.length; i += 1) {
          out.push(await stmts[i].run());
        }
        rawSqlite.exec('RELEASE SAVEPOINT d1_apk_sp');
        return out;
      } catch (err) {
        rawSqlite.exec('ROLLBACK TO SAVEPOINT d1_apk_sp');
        rawSqlite.exec('RELEASE SAVEPOINT d1_apk_sp');
        throw err;
      }
    },
  };

  // @ts-expect-error ESM Cloudflare Worker entrypoint
  const cfWorkerMod = await import('../../cloudflare/worker.mjs');
  const securityGuard = await import('../../cloudflare/securityGuard.mjs');
  securityGuard.__setRateLimitBypassForTests(false);
  securityGuard.__resetMemoryRateLimits();

  const cfWorker = cfWorkerMod.default;
  const env = {
    DB: mockD1,
    APK_VIP_ECDSA_PRIV_JWK: ephemeralKeys.privJwkJson,
    APK_VIP_PIN_SECRET: 'apk_vip_pin_hmac_secret_unit_test_2026_strong',
    SEPAY_WEBHOOK_SECRET: 'sepay_unit_test_secret_2026_strong',
    SEPAY_WEBHOOK_API_KEY: 'sepay_api_key_unit_test_2026_strong_ok',
    SEPAY_ACCOUNT_NUMBER: 'VQRQAOUQW2551',
    SEPAY_BANK_CODE: 'MBBank',
    SEPAY_ACCOUNT_HOLDER: 'HOANG ANH DUC',
    VIETQR_BANK_ID: 'MB',
    VIETQR_ACCOUNT_NO: '0987654321',
    VIETQR_ACCOUNT_NAME: 'HOANG ANH DUC',
    ...extraEnv,
  };
  const ctx = { waitUntil: () => {} };

  return {
    rawSqlite,
    mockD1,
    cfWorker,
    env,
    ctx,
    NodeBuffer,
    pubSpkiDer: ephemeralKeys.pubSpkiDer,
    close: () => {
      securityGuard.__resetMemoryRateLimits();
      rawSqlite.close();
    },
  };
}

describe('Zero-Login 10.000đ/month Android APK Video VIP Backend', () => {
  beforeEach(async () => {
    const securityGuard = await import('../../cloudflare/securityGuard.mjs');
    securityGuard.__setRateLimitBypassForTests(false);
    securityGuard.__resetMemoryRateLimits();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. encodes 64-byte IEEE P1363 (r||s) into strict positive ASN.1 DER and verifies against Node crypto.verify & ApkVipContract SPKI', async () => {
    // @ts-expect-error ESM module
    const apkVip = await import('../../cloudflare/apkVipService.mjs');

    // Case A: r has leading 0x00 bytes + positive byte (< 0x80); s has high bit >= 0x80 requiring 0x00 prefix
    const p1363Sample = new Uint8Array(64);
    p1363Sample[0] = 0x00;
    p1363Sample[1] = 0x00;
    p1363Sample[2] = 0x7f;
    p1363Sample.fill(0x11, 3, 32);
    p1363Sample[32] = 0x89; // high bit set -> must prepend 0x00!
    p1363Sample.fill(0x22, 33, 64);

    const derBytes: Uint8Array = apkVip.ecdsaP1363ToAsn1Der(p1363Sample);
    expect(derBytes[0]).toBe(0x30); // SEQUENCE
    // r: 30 bytes (`0x7f`, 29 * `0x11`) -> tag 0x02, len 30 (0x1e)
    expect(derBytes[2]).toBe(0x02);
    expect(derBytes[3]).toBe(30);
    expect(derBytes[4]).toBe(0x7f);
    // s: 33 bytes (`0x00`, `0x89`, 31 * `0x22`) -> tag 0x02, len 33 (0x21)
    const sOffset = 2 + 2 + 30;
    expect(derBytes[sOffset]).toBe(0x02);
    expect(derBytes[sOffset + 1]).toBe(33);
    expect(derBytes[sOffset + 2]).toBe(0x00);
    expect(derBytes[sOffset + 3]).toBe(0x89);
    expect(derBytes[1]).toBe(2 + 30 + 2 + 33);

    // Case B: Leading 0x00 followed immediately by >= 0x80 (`0x00, 0xf1, ...`) -> strips 0x00 then prepends one 0x00 (total 32 bytes)
    const p1363ZeroThenHigh = new Uint8Array(64);
    p1363ZeroThenHigh[0] = 0x00;
    p1363ZeroThenHigh[1] = 0xf1;
    p1363ZeroThenHigh.fill(0xaa, 2, 32);
    const derZeroHigh: Uint8Array = apkVip.ecdsaP1363ToAsn1Der(p1363ZeroThenHigh);
    expect(derZeroHigh[2]).toBe(0x02);
    expect(derZeroHigh[3]).toBe(32);
    expect(derZeroHigh[4]).toBe(0x00);
    expect(derZeroHigh[5]).toBe(0xf1);
    // s is all zeros -> 0x02 0x01 0x00
    expect(derZeroHigh[36]).toBe(0x02);
    expect(derZeroHigh[37]).toBe(1);
    expect(derZeroHigh[38]).toBe(0x00);

    const [{ nodeFs, NodeBuffer }, ephemeralKeys] = await Promise.all([
      getNodeTestApis(),
      getEphemeralEcdsaP256Fixtures(),
    ]);

    // Case C: Sign 32 distinct lease messages (covering random r/s high-bit combinations) & verify with Node `crypto.verify`
    for (let i = 0; i < 32; i += 1) {
      const msg = apkVip.buildCanonicalApkVipLeaseString({
        deviceIdHash: makeHex64((i % 16).toString(16)),
        payCode: `DCV${String(100000 + i)}`,
        vipUntilMs: 1800000000000 + i * 1000,
        serverNowMs: 1799500000000,
        leaseExpMs: 1800000000000 + i * 1000,
      });
      const sigB64: string = await apkVip.signApkVipLeaseDerB64(msg, {
        APK_VIP_ECDSA_PRIV_JWK: ephemeralKeys.privJwkJson,
      });
      expect(await verifyLeaseSignatureNode(ephemeralKeys.pubSpkiDer, msg, sigB64)).toBe(true);
      expect(
        await verifyLeaseSignatureNode(ephemeralKeys.pubSpkiDer, `${msg}|tampered`, sigB64),
      ).toBe(false);
    }

    // Case D: When local `.secrets/apk-vip-ecdsa.json` is available, verify byte-for-byte match against `ApkVipContract.ECDSA_P256_PUBLIC_SPKI_B64`
    if (nodeFs.existsSync(LOCAL_SECRETS_FILE)) {
      const secretData = JSON.parse(nodeFs.readFileSync(LOCAL_SECRETS_FILE, 'utf-8')) as {
        privJwkJson: string;
        pubSpkiBase64: string;
      };
      expect(secretData.pubSpkiBase64).toBe(CONTRACT_PUBLIC_SPKI_B64);
      const contractPubSpkiDer = NodeBuffer.from(CONTRACT_PUBLIC_SPKI_B64, 'base64');
      const canonicalMsg =
        'dc-apk-vip-v1|0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef|DCV888999|1800604800000|1800000000000|1800604800000';
      const sigDerB64: string = await apkVip.signApkVipLeaseDerB64(canonicalMsg, {
        APK_VIP_ECDSA_PRIV_JWK: secretData.privJwkJson,
      });
      expect(await verifyLeaseSignatureNode(contractPubSpkiDer, canonicalMsg, sigDerB64)).toBe(
        true,
      );
    }
  });

  it('2. handles POST /api/ext/apk-vip/init, offline/online includeQr, token auth (403 on mismatch), and GET /api/ext/apk-vip/qr.png', async () => {
    const h = await createApkVipWorkerHarness();
    try {
      const deviceIdHash = makeHex64('a');
      const deviceToken = makeHex64('b');
      const wrongToken = makeHex64('c');

      // Reject non-64-char-lowercase-hex inputs with 400
      const badInitRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/apk-vip/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' },
          body: JSON.stringify({ deviceIdHash: 'A'.repeat(64), deviceToken }),
        }),
        h.env,
        h.ctx,
      );
      expect(badInitRes.status).toBe(400);

      // Simulate offline VietQR failure during `includeQr: true` -> MUST still succeed (200) and omit `qrPngBase64`!
      const fakePng = new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        ...new Array(48).fill(0x42),
      ]);
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockRejectedValueOnce(new Error('Network offline in test'));

      const initRes1 = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/apk-vip/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' },
          body: JSON.stringify({ deviceIdHash, deviceToken, includeQr: true }),
        }),
        h.env,
        h.ctx,
      );
      expect(initRes1.status).toBe(200);
      const initJson1 = (await initRes1.json()) as {
        ok: boolean;
        isVip: boolean;
        deviceIdHash: string;
        payCode: string;
        recoveryCode: string;
        priceVnd: number;
        vipUntilMs: number;
        serverNowMs: number;
        leaseExpMs: number;
        leaseSigDerB64: string;
        qrPngBase64?: string;
        bank: {
          bankId: string;
          bankName: string;
          accountNo: string;
          accountName: string;
          transferContent: string;
          qrUrl: string;
        };
      };

      expect(initJson1.ok).toBe(true);
      expect(initJson1.isVip).toBe(false);
      expect(initJson1.payCode).toMatch(/^DCV\d{6}$/);
      expect(initJson1.recoveryCode).toMatch(
        new RegExp(`^DCV-${initJson1.payCode.slice(3)}-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$`),
      );
      expect(initJson1.priceVnd).toBe(10_000);
      expect(initJson1.vipUntilMs).toBe(0);
      expect(initJson1.leaseExpMs).toBe(initJson1.serverNowMs);
      expect(initJson1.qrPngBase64).toBeUndefined();
      expect(initJson1.bank).toMatchObject({
        bankId: 'MB',
        bankName: 'MBBank',
        accountNo: '0987654321',
        accountName: 'HOANG ANH DUC',
        transferContent: initJson1.payCode,
        qrUrl: `https://duckchess.chesstutor.workers.dev/api/ext/apk-vip/qr.png?code=${initJson1.payCode}`,
      });

      const canonicalMsg1 = `dc-apk-vip-v1|${deviceIdHash}|${initJson1.payCode}|${initJson1.vipUntilMs}|${initJson1.serverNowMs}|${initJson1.leaseExpMs}`;
      expect(
        await verifyLeaseSignatureNode(h.pubSpkiDer, canonicalMsg1, initJson1.leaseSigDerB64),
      ).toBe(true);

      // Subsequent `/init` with simulated online VietQR returns same payCode/recoveryCode + inline `qrPngBase64`
      fetchSpy.mockResolvedValueOnce(
        new Response(fakePng, {
          status: 200,
          headers: { 'Content-Type': 'image/png' },
        }),
      );
      const initRes2 = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/apk-vip/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' },
          body: JSON.stringify({ deviceIdHash, deviceToken, includeQr: true }),
        }),
        h.env,
        h.ctx,
      );
      expect(initRes2.status).toBe(200);
      const initJson2 = (await initRes2.json()) as typeof initJson1;
      expect(initJson2.payCode).toBe(initJson1.payCode);
      expect(initJson2.recoveryCode).toBe(initJson1.recoveryCode);
      expect(initJson2.qrPngBase64).toBe(h.NodeBuffer.from(fakePng).toString('base64'));

      // Wrong `deviceToken` for existing `deviceIdHash` MUST return 403
      const mismatchRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/apk-vip/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' },
          body: JSON.stringify({ deviceIdHash, deviceToken: wrongToken }),
        }),
        h.env,
        h.ctx,
      );
      expect(mismatchRes.status).toBe(403);

      // `GET /api/ext/apk-vip/qr.png?code=...` validates payCode and returns cached `image/png`
      const badQrRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/apk-vip/qr.png?code=DUCK123456'),
        h.env,
        h.ctx,
      );
      expect(badQrRes.status).toBe(400);

      fetchSpy.mockResolvedValueOnce(
        new Response('<svg xmlns="http://www.w3.org/2000/svg" width="540" height="640"></svg>', {
          status: 200,
          headers: { 'Content-Type': 'image/svg+xml' },
        }),
      );
      const svgQrRes = await h.cfWorker.fetch(
        new Request(initJson1.bank.qrUrl),
        h.env,
        h.ctx,
      );
      expect(svgQrRes.status).toBe(502);

      fetchSpy.mockResolvedValueOnce(
        new Response(fakePng, {
          status: 200,
          headers: { 'Content-Type': 'image/png' },
        }),
      );
      const okQrRes = await h.cfWorker.fetch(
        new Request(initJson1.bank.qrUrl),
        h.env,
        h.ctx,
      );
      expect(okQrRes.status).toBe(200);
      expect(okQrRes.headers.get('content-type')).toBe('image/png');
      expect(okQrRes.headers.get('cache-control')).toBe('public, max-age=86400');
      const qrBuf = new Uint8Array(await okQrRes.arrayBuffer());
      expect(h.NodeBuffer.from(qrBuf).equals(h.NodeBuffer.from(fakePng))).toBe(true);
    } finally {
      h.close();
    }
  });

  it('3. routes SePay DCV\\d{6} webhooks atomically across /api/ext/webhook/sepay and /api/sepay/webhook with idempotency, dual-memo guard, underpaid handling, and 24-month cap', async () => {
    // @ts-expect-error ESM module
    const { hasConflictingDualSepayMemos } = await import('../../cloudflare/sepayHelper.mjs');

    expect(hasConflictingDualSepayMemos('IBFT DCV123456 chuyen khoan')).toBe(false);
    expect(
      hasConflictingDualSepayMemos({
        code: 'DCV123456',
        content: 'MBVCB.9981.DCV123456.CT',
        description: 'BankAPINotify DCV123456',
      }),
    ).toBe(false);
    expect(hasConflictingDualSepayMemos('DCGEM839201 DCV123456')).toBe(true);
    expect(hasConflictingDualSepayMemos('DUCK839201 DCV123456')).toBe(true);
    expect(hasConflictingDualSepayMemos('DC-839201 DCV123456')).toBe(true);
    expect(hasConflictingDualSepayMemos('DCV123456 DCV654321')).toBe(true);

    const h = await createApkVipWorkerHarness();
    try {
      const deviceIdHash = makeHex64('1');
      const deviceToken = makeHex64('2');

      const initRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/apk-vip/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.20' },
          body: JSON.stringify({ deviceIdHash, deviceToken }),
        }),
        h.env,
        h.ctx,
      );
      const { payCode } = (await initRes.json()) as { payCode: string };
      const digits6 = payCode.slice(3);

      const postExtSepay = (payload: Record<string, unknown>) =>
        h.cfWorker.fetch(
          new Request('https://duckchess.chesstutor.workers.dev/api/ext/webhook/sepay', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Apikey ${h.env.SEPAY_WEBHOOK_SECRET}`,
              'CF-Connecting-IP': '203.0.113.21',
            },
            body: JSON.stringify(payload),
          }),
          h.env,
          h.ctx,
        );

      const postMainSepay = (payload: Record<string, unknown>) =>
        h.cfWorker.fetch(
          new Request('https://duckchess.chesstutor.workers.dev/api/sepay/webhook', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Apikey ${h.env.SEPAY_WEBHOOK_API_KEY}`,
              'CF-Connecting-IP': '203.0.113.22',
            },
            body: JSON.stringify(payload),
          }),
          h.env,
          h.ctx,
        );

      // 3A. Dual-memo double-dipping (`DUCK100001` + `DCV...`) -> rejected (`ambiguous_dual_memo`)
      const dualRes = await postExtSepay({
        id: '81001',
        accountNumber: '0987654321',
        transferType: 'in',
        transferAmount: 20_000,
        content: `DUCK100001 ${payCode}`,
      });
      const dualJson = (await dualRes.json()) as { granted: boolean; reason: string };
      expect(dualJson.granted).toBe(false);
      expect(dualJson.reason).toBe('ambiguous_dual_memo');

      // 3B. Underpaid (< 10.000đ) -> records `status = 'underpaid'`, 0 days granted
      const underRes = await postExtSepay({
        id: '81002',
        accountNumber: '0987654321',
        transferType: 'in',
        transferAmount: 5_000,
        content: `IBFT DCV-${digits6}`,
      });
      const underJson = (await underRes.json()) as {
        ok: boolean;
        granted: boolean;
        status: string;
        daysGranted: number;
      };
      expect(underJson.ok).toBe(true);
      expect(underJson.granted).toBe(false);
      expect(underJson.status).toBe('underpaid');
      expect(underJson.daysGranted).toBe(0);

      // 3C. Valid 10.000đ transfer via `/api/ext/webhook/sepay` -> +30 days VIP + signed 7-day lease!
      const credit1Res = await postExtSepay({
        id: '81003',
        accountNumber: '0987654321',
        transferType: 'in',
        transferAmount: 10_000,
        content: `MBVCB.12345.dcv ${digits6}.CT`,
      });
      const credit1Json = (await credit1Res.json()) as {
        ok: boolean;
        granted: boolean;
        status: string;
        daysGranted: number;
        vipUntilMs: number;
      };
      expect(credit1Json.ok).toBe(true);
      expect(credit1Json.granted).toBe(true);
      expect(credit1Json.status).toBe('credited');
      expect(credit1Json.daysGranted).toBe(30);

      // Verify `/init` now issues a 7-day capped VIP lease verified by Node ECDSA
      const afterVipInit = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/apk-vip/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.20' },
          body: JSON.stringify({ deviceIdHash, deviceToken, includeQr: true }),
        }),
        h.env,
        h.ctx,
      );
      const afterVipJson = (await afterVipInit.json()) as {
        isVip: boolean;
        vipUntilMs: number;
        serverNowMs: number;
        leaseExpMs: number;
        leaseSigDerB64: string;
      };
      expect(afterVipJson.isVip).toBe(true);
      expect(afterVipJson.vipUntilMs).toBe(credit1Json.vipUntilMs);
      expect(afterVipJson.leaseExpMs).toBe(afterVipJson.serverNowMs + 7 * 86_400_000);
      const paidCanonicalMsg = `dc-apk-vip-v1|${deviceIdHash}|${payCode}|${afterVipJson.vipUntilMs}|${afterVipJson.serverNowMs}|${afterVipJson.leaseExpMs}`;
      expect(
        await verifyLeaseSignatureNode(h.pubSpkiDer, paidCanonicalMsg, afterVipJson.leaseSigDerB64),
      ).toBe(true);

      // 3D. Replay of tx `81003` on BOTH `/api/ext/webhook/sepay` and `/api/sepay/webhook` -> 200 OK duplicate no-op
      const replayExtRes = await postExtSepay({
        id: '81003',
        accountNumber: '0987654321',
        transferType: 'in',
        transferAmount: 10_000,
        content: payCode,
      });
      const replayExtJson = (await replayExtRes.json()) as {
        duplicate: boolean;
        vipUntilMs: number;
      };
      expect(replayExtJson.duplicate).toBe(true);
      expect(replayExtJson.vipUntilMs).toBe(credit1Json.vipUntilMs);

      const replayMainRes = await postMainSepay({
        id: '81003',
        subAccount: 'VQRQAOUQW2551',
        transferType: 'in',
        transferAmount: 10_000,
        content: payCode,
      });
      const replayMainJson = (await replayMainRes.json()) as {
        duplicate: boolean;
        vipUntilMs: number;
      };
      expect(replayMainJson.duplicate).toBe(true);
      expect(replayMainJson.vipUntilMs).toBe(credit1Json.vipUntilMs);

      // 3E. Fallback `/api/sepay/webhook` with 25.000đ -> `Math.floor(25000 / 10000) = 2` months = +60 days stacked!
      const credit2Res = await postMainSepay({
        id: '81004',
        subAccount: 'VQRQAOUQW2551',
        transferType: 'in',
        transferAmount: 25_000,
        content: `NAPAS ${payCode}`,
      });
      const credit2Json = (await credit2Res.json()) as {
        granted: boolean;
        daysGranted: number;
        vipUntilMs: number;
      };
      expect(credit2Json.granted).toBe(true);
      expect(credit2Json.daysGranted).toBe(60);
      expect(credit2Json.vipUntilMs).toBe(credit1Json.vipUntilMs + 60 * 86_400_000);

      // 3F. Large transfer 300.000đ -> capped at 24 months (`720` days), total_paid_vnd = 10k + 25k + 300k = 335.000đ
      const creditCapRes = await postExtSepay({
        id: '81005',
        accountNumber: '0987654321',
        transferType: 'in',
        transferAmount: 300_000,
        content: payCode,
      });
      const creditCapJson = (await creditCapRes.json()) as {
        granted: boolean;
        daysGranted: number;
        vipUntilMs: number;
      };
      expect(creditCapJson.granted).toBe(true);
      expect(creditCapJson.daysGranted).toBe(24 * 30);

      const subRow = h.rawSqlite
        .prepare('SELECT total_paid_vnd FROM apk_vip_subscriptions WHERE pay_code = ?')
        .get(payCode) as { total_paid_vnd: number };
      expect(subRow.total_paid_vnd).toBe(335_000);
    } finally {
      h.close();
    }
  });

  it('4. enforces 5-fail/30m brute-force lock, unpaid shell cleanup, paid MAX(vip_until_ms) merge, and 2-device/30d transfer cap on POST /api/ext/apk-vip/recover', async () => {
    const h = await createApkVipWorkerHarness();
    try {
      const devA = { id: makeHex64('1'), tok: makeHex64('a') };
      const devB = { id: makeHex64('2'), tok: makeHex64('b') };
      const devC = { id: makeHex64('3'), tok: makeHex64('c') };
      const devD = { id: makeHex64('4'), tok: makeHex64('d') };

      const callInit = async (deviceIdHash: string, deviceToken: string, ip = '198.51.100.50') => {
        const res = await h.cfWorker.fetch(
          new Request('https://duckchess.chesstutor.workers.dev/api/ext/apk-vip/init', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
            body: JSON.stringify({ deviceIdHash, deviceToken }),
          }),
          h.env,
          h.ctx,
        );
        return { status: res.status, body: (await res.json()) as Record<string, unknown> };
      };

      const callRecover = async (
        deviceIdHash: string,
        deviceToken: string,
        recoveryCode: string,
        ip = '198.51.100.50',
      ) => {
        const res = await h.cfWorker.fetch(
          new Request('https://duckchess.chesstutor.workers.dev/api/ext/apk-vip/recover', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'CF-Connecting-IP': ip,
            },
            body: JSON.stringify({ deviceIdHash, deviceToken, recoveryCode }),
          }),
          h.env,
          h.ctx,
        );
        return {
          status: res.status,
          headers: res.headers,
          body: (await res.json()) as Record<string, unknown>,
        };
      };

      // Initialize Device A and credit 30 days VIP (10.000đ)
      const initA = await callInit(devA.id, devA.tok);
      const payCodeA = String(initA.body.payCode);
      const recoveryCodeA = String(initA.body.recoveryCode);
      const digitsA = payCodeA.slice(3);

      await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/webhook/sepay', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Apikey ${h.env.SEPAY_WEBHOOK_SECRET}`,
            'CF-Connecting-IP': '198.51.100.99',
          },
          body: JSON.stringify({
            id: '91001',
            accountNumber: '0987654321',
            transferType: 'in',
            transferAmount: 10_000,
            content: payCodeA,
          }),
        }),
        h.env,
        h.ctx,
      );

      // 4A. Attacker IP `198.51.100.77` fails 5 times -> 403; 6th attempt (even with valid code!) -> 429
      const wrongSuffix = recoveryCodeA.endsWith('AAAA') ? 'BBBB' : 'AAAA';
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        const failRes = await callRecover(
          devB.id,
          devB.tok,
          `DCV-${digitsA}-${wrongSuffix}`,
          '198.51.100.77',
        );
        expect(failRes.status).toBe(403);
      }
      const blocked6th = await callRecover(
        devB.id,
        devB.tok,
        recoveryCodeA,
        '198.51.100.77',
      );
      expect(blocked6th.status).toBe(429);
      expect(Number(blocked6th.headers.get('retry-after') || 0)).toBeGreaterThan(0);

      // 4B. Reinstall on SAME Device A (same `deviceIdHash`, brand-new `deviceToken`) refreshes token WITHOUT using a 30d rebind slot
      const reinstalledTokA = makeHex64('e');
      const sameDeviceRecover = await callRecover(
        devA.id,
        reinstalledTokA,
        `  ${recoveryCodeA.toLowerCase().replace(/-/g, ' ')}  `,
        '198.51.100.51',
      );
      expect(sameDeviceRecover.status).toBe(200);
      expect(sameDeviceRecover.body.isVip).toBe(true);
      expect((await callInit(devA.id, reinstalledTokA)).status).toBe(200);

      // 4C. Device B opens app first (creating an unpaid shell row in `apk_vip_subscriptions`), then recovers `recoveryCodeA` (Rebind #1)
      const shellB = await callInit(devB.id, devB.tok, '198.51.100.52');
      expect(shellB.body.isVip).toBe(false);
      expect(shellB.body.payCode).not.toBe(payCodeA);

      const rebind1 = await callRecover(devB.id, devB.tok, recoveryCodeA, '198.51.100.52');
      expect(rebind1.status).toBe(200);
      expect(rebind1.body.isVip).toBe(true);
      expect(rebind1.body.payCode).toBe(payCodeA);
      const vipUntilA = Number(rebind1.body.vipUntilMs);

      // Verify signed lease for Device B
      const msgB = `dc-apk-vip-v1|${devB.id}|${payCodeA}|${rebind1.body.vipUntilMs}|${rebind1.body.serverNowMs}|${rebind1.body.leaseExpMs}`;
      expect(
        await verifyLeaseSignatureNode(h.pubSpkiDer, msgB, String(rebind1.body.leaseSigDerB64)),
      ).toBe(true);

      // Old Device A no longer owns `payCodeA` (calling `/init` on Device A allocates a new unpaid subscription)
      const oldACheck = await callInit(devA.id, reinstalledTokA, '198.51.100.51');
      expect(oldACheck.body.isVip).toBe(false);
      expect(oldACheck.body.payCode).not.toBe(payCodeA);

      // 4D. Device C ALREADY has active paid 60-day VIP (`20.000đ` paid), then recovers `recoveryCodeA` (Rebind #2) -> merges `MAX(vip_until_ms)`!
      const initC = await callInit(devC.id, devC.tok, '198.51.100.53');
      const payCodeC = String(initC.body.payCode);
      const creditCRes = await h.cfWorker.fetch(
        new Request('https://duckchess.chesstutor.workers.dev/api/ext/webhook/sepay', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Apikey ${h.env.SEPAY_WEBHOOK_SECRET}`,
            'CF-Connecting-IP': '198.51.100.99',
          },
          body: JSON.stringify({
            id: '91002',
            accountNumber: '0987654321',
            transferType: 'in',
            transferAmount: 20_000,
            content: payCodeC,
          }),
        }),
        h.env,
        h.ctx,
      );
      const creditCJson = (await creditCRes.json()) as { vipUntilMs: number };
      expect(creditCJson.vipUntilMs).toBeGreaterThan(vipUntilA);

      const rebind2 = await callRecover(devC.id, devC.tok, recoveryCodeA, '198.51.100.53');
      expect(rebind2.status).toBe(200);
      expect(rebind2.body.payCode).toBe(payCodeA);
      expect(Number(rebind2.body.vipUntilMs)).toBe(creditCJson.vipUntilMs);

      // 4E. Rebind #3 within 30 days (Device C -> Device D) MUST be blocked with 429
      const rebind3 = await callRecover(devD.id, devD.tok, recoveryCodeA, '198.51.100.54');
      expect(rebind3.status).toBe(429);
      expect(String(rebind3.body.error)).toContain('Mã VIP đã chuyển tối đa 2 thiết bị trong 30 ngày');
    } finally {
      h.close();
    }
  });
});
