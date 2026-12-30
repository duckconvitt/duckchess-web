import { describe, expect, it } from 'vitest';
import {
  extractDuckChessIdentitiesFromInput,
  parseGoogleSheetCsvRows,
  resetGoogleFormSyncThrottleForTests,
  syncGoogleFormVoiceRewards,
} from '../../../cloudflare/googleFormRewardSync.mjs';
import {
  composeDynamicChessPhraseSlugs,
  concatMp3Buffers,
  decryptStoredGiftCode,
  detectInviteCodeVoiceId,
  encryptGiftCodeForStorage,
  getVerifiedInternalCodeInfo,
  getVerifiedMahiruCodeHash,
  issueInternalVoiceGrant,
  issueMahiruUserGrant,
  maskRedeemedGiftCode,
  resolveMahiruPackAudioBytes,
  verifyInternalVoiceGrant,
  verifyMahiruInviteCode,
  verifyMahiruUserGrant,
} from '../../../cloudflare/mahiruPack.mjs';
import {
  buildMahiruFeedbackFormUrl,
  MAHIRU_FEEDBACK_FORM_VIEW_URL,
  MAHIRU_FEEDBACK_USER_ENTRY_KEY,
} from '@/shared/constants';
import { cleanTextForVietnameseSpeech } from '../speech';

const TEST_DEDICATED_GRANT_SECRET =
  'f8b47c19e20a45d6813c9b7e502a6f1d9c84e7b23a510f6d8e2c4b9a17f305e2';

describe('Protected Mahiru Pack Security & Dynamic Phrase Composer', () => {
  it('validates 16-char alphanumeric salted SHA-256 invite codes and rejects weak 6-digit codes', async () => {
    const strongCode = 'duckchess-mahiru-a9f3k7m2p8q4x6z1';
    const encoder = new TextEncoder();
    const digest = await crypto.subtle.digest(
      'SHA-256',
      encoder.encode(`duckchess-mahiru-internal-v1:${strongCode}`),
    );
    const strongHash = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    expect(await verifyMahiruInviteCode(strongCode, strongHash)).toBe(true);
    expect(await verifyMahiruInviteCode('  DUCKCHESS-MAHIRU-A9F3K7M2P8Q4X6Z1 ', strongHash)).toBe(
      true,
    );
    // Weak 6-digit codes MUST be rejected even if hashed
    const weak6Digit = 'duckchess-mahiru-123456';
    const weakDigest = await crypto.subtle.digest(
      'SHA-256',
      encoder.encode(`duckchess-mahiru-internal-v1:${weak6Digit}`),
    );
    const weakHash = Array.from(new Uint8Array(weakDigest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    expect(detectInviteCodeVoiceId(weak6Digit)).toBeNull();
    expect(await verifyMahiruInviteCode(weak6Digit, weakHash)).toBe(false);
    expect(await verifyMahiruInviteCode('', strongHash)).toBe(false);
    expect(await verifyMahiruInviteCode('invalid-format', strongHash)).toBe(false);
    expect(await verifyMahiruInviteCode(strongCode, '')).toBe(false);
  });

  it('composes dynamic Chess commentary & Game Review lines into seamless MP3 phrase slugs', () => {
    const blunderLine =
      'Sai lầm nghiêm trọng! Sau nước Tượng ăn đê một, quân ở hát năm bị bỏ không. Nước an toàn hơn là Hậu gờ bốn.';
    expect(composeDynamicChessPhraseSlugs(blunderLine)).toEqual([
      'op_blunder',
      'hang_h5',
      'best_piece_q',
      'dest_g4',
    ]);

    const brilliantLine =
      'Nước đi thiên tài! Bạn táo bạo thí Xe ở ép hai để mở toang thế tấn công.';
    expect(composeDynamicChessPhraseSlugs(brilliantLine)).toEqual(['op_brilliant', 'sac_f2']);

    const mistakeKnightRec =
      'Sai lầm! Quân ở đê bốn không ai bảo vệ. Nước tốt hơn là Mã xê ba.';
    expect(composeDynamicChessPhraseSlugs(mistakeKnightRec)).toEqual([
      'op_mistake',
      'hang_d4',
      'best_piece_n',
      'dest_c3',
    ]);

    const forkLine = 'Chính xác! Đòn chĩa đôi bằng Mã ở xê bảy tạo ưu thế lớn.';
    expect(composeDynamicChessPhraseSlugs(forkLine)).toEqual(['m_fork', 'pos_c7']);

    // Unscripted UI, Practice Arena, and Tricky lines MUST return [] (strictly silent, zero random fallback!)
    const unscriptedSamples = [
      'Chọn Đua Tốc Độ 3 Phút, Sinh Tồn 3 Mạng hoặc Luyện Theo Chủ Đề để rèn nhãn quan chiến thuật sắc bén mỗi ngày!',
      'Tìm đòn chiếu hết ở hàng ngang đáy trong 2 nước!',
      'Khai cuộc Ý giúp kiểm soát trung tâm rất nhanh.',
      'Sai mất rồi! Đáp án chuẩn là Xe ăn ép bảy.',
      'Nước đi hiểm hóc! Bạn chơi hát năm gài bẫy chiến thuật lên hát năm.',
      'Chào bạn! Gia sư chỉ lên tiếng khi bạn đi Nước Thiên Tài, Sai Lầm hoặc Sai Lầm Nghiêm Trọng để bạn tập trung thi đấu.',
    ];
    for (const line of unscriptedSamples) {
      expect(composeDynamicChessPhraseSlugs(line), `Should be silent for: ${line}`).toEqual([]);
    }
  });

  it('concatenates CBR MP3 byte buffers losslessly in order', () => {
    const a = new Uint8Array([1, 2, 3]);
    const b = new Uint8Array([4, 5]);
    const merged = concatMp3Buffers([a, b]);
    expect(Array.from(merged)).toEqual([1, 2, 3, 4, 5]);
  });

  it('enforces 1-Code-Per-Account binding, dedicated HMAC secret, v3 expiry, and session-user matching', async () => {
    // @ts-expect-error Node-only SQLite module used in Vitest runtime
    const { createDuckChessDatabase } = await import('../../../backend/duckchessDb.mjs');
    const enc = new TextEncoder();
    const mkHash = async (salt: string, c: string) => {
      const d = await crypto.subtle.digest('SHA-256', enc.encode(`${salt}${c}`));
      return Array.from(new Uint8Array(d))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    };
    const code1 = 'duckchess-mahiru-1111aaaa2222bbbb';
    const code2 = 'duckchess-mahiru-3333cccc4444dddd';
    const hash1 = await mkHash('duckchess-mahiru-internal-v1:', code1);
    const hash2 = await mkHash('duckchess-mahiru-internal-v1:', code2);
    const csv = `${hash1},${hash2}`;

    const db = createDuckChessDatabase(':memory:');
    try {
      const userA = db.registerAccount({
        username: 'alice_chess',
        password: 'password123',
        displayName: 'Alice',
        acceptTerms: true,
        acceptPrivacy: true,
      }).user;
      const userB = db.registerAccount({
        username: 'bob_chess',
        password: 'password123',
        displayName: 'Bob',
        acceptTerms: true,
        acceptPrivacy: true,
      }).user;

      expect(db.getVoiceUnlockForUser(userA.id).unlocked).toBe(false);
      const verifiedHash1 = await getVerifiedMahiruCodeHash(code1, csv);
      expect(verifiedHash1).toBe(hash1);

      // 1. Account A redeems Code #1 -> succeeds
      const r1 = db.redeemVoiceInviteCode(userA.id, verifiedHash1!);
      expect(r1.status).toBe('redeemed');
      expect(db.getVoiceUnlockForUser(userA.id).unlocked).toBe(true);

      // 2. Account B attempts to reuse Code #1 -> MUST throw 403 Forbidden
      expect(() => db.redeemVoiceInviteCode(userB.id, verifiedHash1!)).toThrow(
        /tài khoản khác|1 lần duy nhất/i,
      );
      expect(db.getVoiceUnlockForUser(userB.id).unlocked).toBe(false);

      // 3. Account A re-submits their own Code #1 -> succeeds for rightful owner
      const rSame = db.redeemVoiceInviteCode(userA.id, verifiedHash1!);
      expect(rSame.status).toBe('already_bound_to_this_account');

      // 4. Account A accidentally enters Code #2 -> preserves Code #2 unburned for Account B!
      const verifiedHash2 = await getVerifiedMahiruCodeHash(code2, csv);
      const rPreserve = db.redeemVoiceInviteCode(userA.id, verifiedHash2!);
      expect(rPreserve.status).toBe('account_already_unlocked_code_preserved');

      const rBobCode2 = db.redeemVoiceInviteCode(userB.id, verifiedHash2!);
      expect(rBobCode2.status).toBe('redeemed');
      expect(db.getVoiceUnlockForUser(userB.id).unlocked).toBe(true);

      // 5. Rejects comma-separated `*_CODE_HASHES` if misused as HMAC signing secret!
      await expect(issueMahiruUserGrant(userA.id, csv)).rejects.toThrow(/VOICE_GRANT_HMAC_SECRET/);

      // 6. Expiring v3 HMAC user grant verification + strict caller userId match
      const nowMs = 1_797_500_000_000;
      const grantA = await issueMahiruUserGrant(userA.id, TEST_DEDICATED_GRANT_SECRET, {
        nowMs,
        ttlSec: 3600,
      });
      expect(grantA.startsWith('v3.mahiru.')).toBe(true);
      expect(
        (
          await verifyMahiruUserGrant(grantA, TEST_DEDICATED_GRANT_SECRET, {
            nowMs: nowMs + 1800_000,
            expectedUserId: userA.id,
          })
        ).valid,
      ).toBe(true);

      // Expired after 1h -> rejected!
      expect(
        (
          await verifyMahiruUserGrant(grantA, TEST_DEDICATED_GRANT_SECRET, {
            nowMs: nowMs + 3601_000,
            expectedUserId: userA.id,
          })
        ).valid,
      ).toBe(false);

      // Shared with User B -> rejected (`expectedUserId` mismatch)!
      expect(
        (
          await verifyMahiruUserGrant(grantA, TEST_DEDICATED_GRANT_SECRET, {
            nowMs: nowMs + 60_000,
            expectedUserId: userB.id,
          })
        ).valid,
      ).toBe(false);

      // Legacy permanent `v2.` token -> rejected!
      expect(
        (
          await verifyMahiruUserGrant(
            `v2.mahiru.${userA.id}.${'a'.repeat(32)}`,
            TEST_DEDICATED_GRANT_SECRET,
          )
        ).valid,
      ).toBe(false);

      // 7. Independent 'dopamine' & 'aatrox' 16-char codes & cross-pack isolation
      const dopCode = 'duckchess-dopamine-5555eeee6666ffff';
      const dopHash = await mkHash('duckchess-dopamine-internal-v1:', dopCode);
      expect(detectInviteCodeVoiceId(dopCode)).toBe('dopamine');

      const info = await getVerifiedInternalCodeInfo(dopCode, {
        mahiru: csv,
        dopamine: dopHash,
      });
      expect(info).toEqual({ voiceId: 'dopamine', codeHash: dopHash });

      const rDopA = db.redeemVoiceInviteCode(userA.id, dopHash, 'dopamine');
      expect(rDopA.status).toBe('redeemed');

      const dopGrantA = await issueInternalVoiceGrant(
        'dopamine',
        userA.id,
        TEST_DEDICATED_GRANT_SECRET,
      );
      expect(
        (
          await verifyInternalVoiceGrant(dopGrantA, 'dopamine', TEST_DEDICATED_GRANT_SECRET, {
            expectedUserId: userA.id,
          })
        ).valid,
      ).toBe(true);
      expect(
        (
          await verifyInternalVoiceGrant(dopGrantA, 'mahiru', TEST_DEDICATED_GRANT_SECRET, {
            expectedUserId: userA.id,
          })
        ).valid,
      ).toBe(false);

      const aatCode = 'duckchess-aatrox-777788889999aaaa';
      const aatHash = await mkHash('duckchess-aatrox-internal-v1:', aatCode);
      expect(detectInviteCodeVoiceId(aatCode)).toBe('aatrox');
      const rAatA = db.redeemVoiceInviteCode(userA.id, aatHash, 'aatrox');
      expect(rAatA.status).toBe('redeemed');

      const remCode = 'duckchess-rem-bbbbccccddddeeee';
      const remHash = await mkHash('duckchess-rem-internal-v1:', remCode);
      expect(detectInviteCodeVoiceId(remCode)).toBe('rem');
      const rRemA = db.redeemVoiceInviteCode(userA.id, remHash, 'rem');
      expect(rRemA.status).toBe('redeemed');

      const luffyCode = 'duckchess-luffy-ffff000011112222';
      const luffyHash = await mkHash('duckchess-luffy-internal-v1:', luffyCode);
      expect(detectInviteCodeVoiceId(luffyCode)).toBe('luffy');
      const rLuffyA = db.redeemVoiceInviteCode(userA.id, luffyHash, 'luffy');
      expect(rLuffyA.status).toBe('redeemed');

      const doraemonCode = 'duckchess-doraemon-3333444455556666';
      const doraemonHash = await mkHash('duckchess-doraemon-internal-v1:', doraemonCode);
      expect(detectInviteCodeVoiceId(doraemonCode)).toBe('doraemon');
      const rDorA = db.redeemVoiceInviteCode(userA.id, doraemonHash, 'doraemon');
      expect(rDorA.status).toBe('redeemed');

      // AES-256-GCM gift code vault encryption + redeemed gift code masking (`MEDIUM-03`)
      const cipherGift = await encryptGiftCodeForStorage(
        doraemonCode,
        TEST_DEDICATED_GRANT_SECRET,
      );
      expect(cipherGift).toMatch(/^enc:v1:[0-9a-f]{24}:[0-9a-f]+$/);
      expect(cipherGift).not.toContain(doraemonCode);
      expect(await decryptStoredGiftCode(cipherGift, TEST_DEDICATED_GRANT_SECRET)).toBe(
        doraemonCode,
      );
      expect(await decryptStoredGiftCode(cipherGift, 'wrong_secret_key_that_fails_tag_check')).toBeNull();
      expect(maskRedeemedGiftCode(doraemonCode)).toBe('duckchess-doraemon-3333********6666');

      expect(
        db
          .getVoiceUnlocksForUser(userA.id)
          .map((u: { voiceId: string }) => u.voiceId)
          .sort(),
      ).toEqual(['aatrox', 'dopamine', 'doraemon', 'luffy', 'mahiru', 'rem']);
    } finally {
      db.close();
    }
  });

  it('resolves exact, Elo-prefixed, and dynamic multi-clause MP3 streams from local pack when present', async () => {
    // @ts-expect-error Node-only fs module in Vitest
    const fs = await import('node:fs');
    // @ts-expect-error Node-only path module in Vitest
    const path = await import('node:path');
    const cwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();
    const packRoot = path.resolve(cwd, 'public', '_mahiru_pack');
    if (!fs.existsSync(path.join(packRoot, 'audio', 'pack_meta.json'))) {
      return;
    }
    const loader = async (relPath: string): Promise<Uint8Array | null> => {
      const full = path.join(packRoot, relPath);
      if (!fs.existsSync(full)) return null;
      const buf = await fs.promises.readFile(full);
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    };

    const welcomeClean = cleanTextForVietnameseSpeech(
      'Chào mừng bạn đến với học viện cờ vua DuckChess, hôm nay chúng ta sẽ cùng rèn luyện tư duy chiến thuật nhé.',
    );
    const exactMp3 = await resolveMahiruPackAudioBytes(welcomeClean, loader);
    expect(exactMp3).not.toBeNull();
    expect(exactMp3!.byteLength).toBeGreaterThan(5000);

    const dynamicBlunderClean = cleanTextForVietnameseSpeech(
      'Sai lầm nghiêm trọng! Sau nước Bxd1, quân ở [h5] bị bỏ không. Nước an toàn hơn là Qg4.',
    );
    const composedMp3 = await resolveMahiruPackAudioBytes(dynamicBlunderClean, loader);
    expect(composedMp3).not.toBeNull();
    expect(composedMp3!.byteLength).toBeGreaterThan(8000);
  });

  it('builds pre-filled Google Form review URL with DuckChess @username and DC-XXXXXX public code', () => {
    expect(buildMahiruFeedbackFormUrl(null)).toBe(MAHIRU_FEEDBACK_FORM_VIEW_URL);

    const prefilled = buildMahiruFeedbackFormUrl({
      username: 'vit_ngao_nghe',
      publicCode: 'DC-100001',
      displayName: 'Vịt Ngạo Nghễ',
    });
    const parsed = new URL(prefilled);
    expect(`${parsed.origin}${parsed.pathname}`).toBe(MAHIRU_FEEDBACK_FORM_VIEW_URL);
    expect(parsed.searchParams.get('usp')).toBe('pp_url');
    expect(parsed.searchParams.get(MAHIRU_FEEDBACK_USER_ENTRY_KEY)).toBe(
      '@vit_ngao_nghe · DC-100001',
    );
  });

  it('automatically unlocks Mahiru voice directly for the DuckChess ID / Username entered in Google Form CSV', async () => {
    resetGoogleFormSyncThrottleForTests();
    const [dbModPath] = ['../../../backend/duckchessDb.mjs'];
    const { createDuckChessDatabase } = (await import(dbModPath)) as {
      createDuckChessDatabase: (p: string) => {
        close: () => void;
        registerAccount: (p: Record<string, unknown>) => {
          user: { id: string; publicCode: string; username: string };
        };
        getVoiceUnlockForUser: (uid: string, vid?: string) => { unlocked: boolean };
        grantVoiceFromFormSubmission: (p: {
          publicCodes: string[];
          usernames: string[];
          submissionHash: string;
          voiceId?: string;
        }) => { granted: boolean; userId?: string };
      };
    };
    const memDb = createDuckChessDatabase(':memory:');
    try {
      const regA = memDb.registerAccount({
        username: 'kythu_auto_a',
        password: 'StrongPassword123!',
        displayName: 'Kỳ Thủ A',
        acceptTerms: true,
        acceptPrivacy: true,
        consentVersion: '2026.1-VN',
      });
      const regB = memDb.registerAccount({
        username: 'kythu_auto_b',
        password: 'StrongPassword123!',
        displayName: 'Kỳ Thủ B',
        acceptTerms: true,
        acceptPrivacy: true,
        consentVersion: '2026.1-VN',
      });

      expect(extractDuckChessIdentitiesFromInput(`@kythu_auto_a · ${regA.user.publicCode}`)).toEqual({
        publicCodes: [regA.user.publicCode],
        usernames: ['kythu_auto_a'],
      });
      expect(extractDuckChessIdentitiesFromInput('  dc-654321 ')).toEqual({
        publicCodes: ['DC-654321'],
        usernames: [],
      });

      const mockCsv = [
        '"Timestamp","Username hoặc Mã ID DuckChess","Mức độ hài lòng","Tính năng","Đánh giá chi tiết"',
        `"12/24/2026 00:12:05","${regA.user.publicCode}","5 sao — Rất tuyệt vời","","Giao diện phân tích nước hiểm hóc (!?) quá mượt,\nrất giống Chess.com!"`,
        `"12/24/2026 00:13:10","@kythu_auto_b","4 sao — Tốt","","a"`,
      ].join('\n');

      const parsedRows = parseGoogleSheetCsvRows(mockCsv);
      expect(parsedRows.length).toBe(3);

      const syncRes = await syncGoogleFormVoiceRewards({
        db: memDb,
        csvUrl: 'https://docs.google.com/spreadsheets/d/mock/gviz/tq?tqx=out:csv',
        force: true,
        fetchImpl: async () =>
          new Response(mockCsv, {
            status: 200,
            headers: { 'Content-Type': 'text/csv; charset=utf-8' },
          }),
      });

      expect(syncRes.synced).toBe(true);
      expect(syncRes.grantedUserIds).toEqual([regA.user.id]);
      expect(memDb.getVoiceUnlockForUser(regA.user.id, 'mahiru').unlocked).toBe(true);
      // Row 2 had a 1-char junk review ("a"), so User B must NOT be unlocked
      expect(memDb.getVoiceUnlockForUser(regB.user.id, 'mahiru').unlocked).toBe(false);
    } finally {
      memDb.close();
    }
  });
});
