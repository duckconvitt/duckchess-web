/**
 * Shared Gem Economy & SePay VietQR / Webhook Verification Helpers
 * Used identically across Cloudflare Workers (`d1Service.mjs` / `worker.mjs`)
 * and Node.js SQLite (`duckchessDb.mjs` / `dbHttpHandler.mjs`).
 */

export const SEPAY_MIN_DONATE_VND = 10_000;
export const SEPAY_VND_PER_GEM = 1_000;
export const DAILY_CHECKIN_REWARD_GEMS = 1;
export const CAMPAIGN_FULL_REWARD_GEMS = 5;
export const LUFFY_WIN_REWARD_GEMS = 5;
export const NEW_YEAR_2027_LIXI_DATE_VN = '2027-01-01';
export const NEW_YEAR_2027_LIXI_MIN_GEMS = 7;
export const NEW_YEAR_2027_LIXI_MAX_GEMS = 17;
export const TOTAL_CURRICULUM_TILES = 64; // 8 stages × (7 lessons + 1 boss)
export const VOICE_CHEST_COST_GEMS = 10;
export const PIECE_THEME_SHOP_COST_GEMS = 10;

export const SHOP_PIECE_THEMES_CATALOG = [
  {
    themeId: 'sweet',
    nameVi: 'Bánh Ngọt',
    costGems: PIECE_THEME_SHOP_COST_GEMS,
  },
  {
    themeId: 'wizard',
    nameVi: 'Phù Thuỷ',
    costGems: PIECE_THEME_SHOP_COST_GEMS,
  },
];

export function getShopPieceThemeSpec(rawThemeId) {
  const id = String(rawThemeId || '').trim().toLowerCase();
  return SHOP_PIECE_THEMES_CATALOG.find((item) => item.themeId === id) || null;
}

export const VOICE_CHEST_POOL = [
  {
    voiceId: 'doraemon',
    nameVi: 'Mèo Ú Doraemon',
    rarity: 'milspec',
    rarityLabelVi: 'Tinh Anh',
    colorHex: '#38BDF8',
    weight: 24,
    thumbSrc: '/assets/chest/voices/doraemon.png',
    taglineVi: 'Giọng Mèo Ú thế kỷ 22 lanh lảnh, vui nhộn kèm túi bảo bối chiến thuật',
  },
  {
    voiceId: 'dopamine',
    nameVi: 'Full Thanh Đôpamine',
    rarity: 'restricted',
    rarityLabelVi: 'Cực Phẩm',
    colorHex: '#A855F7',
    weight: 22,
    thumbSrc: '/assets/chest/voices/dopamine.png',
    taglineVi: 'Giọng bình luận bùng nổ năng lượng trên từng pha phối hợp',
  },
  {
    voiceId: 'rem',
    nameVi: 'Hầu Gái Rem',
    rarity: 'classified',
    rarityLabelVi: 'Tuyệt Sắc',
    colorHex: '#EC4899',
    weight: 22,
    thumbSrc: '/assets/chest/voices/rem.png',
    taglineVi: 'Giọng hầu gái trong trẻo, ngọt ngào tận tụy cổ vũ bạn',
  },
  {
    voiceId: 'aatrox',
    nameVi: 'Quỷ Kiếm Darking',
    rarity: 'covert',
    rarityLabelVi: 'Thần Thoại',
    colorHex: '#EF4444',
    weight: 20,
    thumbSrc: '/assets/chest/voices/aatrox.png',
    taglineVi: 'Giọng chiến tướng trầm hùng, đanh thép và uy lực',
  },
  {
    voiceId: 'luffy',
    nameVi: 'Thuyền Trưởng Luffy',
    rarity: 'gold',
    rarityLabelVi: 'Hoàng Kim ★',
    colorHex: '#F59E0B',
    weight: 12,
    thumbSrc: '/assets/chest/voices/luffy.png',
    taglineVi: 'Giọng gia sư nhiệt huyết máu lửa kèm điệu cười Shishishi',
  },
];

function cryptoRandomFloat() {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] / 0x100000000;
}

/**
 * Cryptographically rolls an unbiased random integer in `[7, 17]` inclusive (11 outcomes)
 * for the New Year's Day `01/01/2027` Lì Xì Login Gift.
 */
export function rollNewYear2027LixiGems(randomFloatFn = cryptoRandomFloat) {
  const span = NEW_YEAR_2027_LIXI_MAX_GEMS - NEW_YEAR_2027_LIXI_MIN_GEMS + 1;
  const fn = typeof randomFloatFn === 'function' ? randomFloatFn : cryptoRandomFloat;
  const rand = Math.max(0, Math.min(0.999999999, Number(fn()) || 0));
  return NEW_YEAR_2027_LIXI_MIN_GEMS + Math.floor(rand * span);
}

const GIFT_CODE_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'; // 36 chars (252 = 36 * 7 unbiased threshold)

export const LEGACY_VOICE_CHEST_META = {
  mahiru: {
    voiceId: 'mahiru',
    nameVi: 'Trợ Lý Mahiru',
    rarity: 'milspec',
    rarityLabelVi: 'Tinh Anh',
    colorHex: '#38BDF8',
    weight: 0,
    thumbSrc: '/assets/chest/voices/mahiru.png',
    taglineVi: 'Giọng trợ lý học đường dịu dàng, chuẩn mực và rõ chữ',
  },
};

export const VOICE_INVITE_CODE_SALTS = {
  mahiru: 'duckchess-mahiru-internal-v1:',
  dopamine: 'duckchess-dopamine-internal-v1:',
  aatrox: 'duckchess-aatrox-internal-v1:',
  rem: 'duckchess-rem-internal-v1:',
  luffy: 'duckchess-luffy-internal-v1:',
  doraemon: 'duckchess-doraemon-internal-v1:',
};

export function generateRandomAlnum16() {
  let out = '';
  const buf = new Uint8Array(32);
  while (out.length < 16) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && out.length < 16; i += 1) {
      if (buf[i] < 252) {
        out += GIFT_CODE_ALPHABET[buf[i] % 36];
      }
    }
  }
  return out;
}

/**
 * Computes transparent fixed drop probabilities across all 5 special voices.
 * Every spin rolls across all 5 voices at their true base weights:
 * - Unowned voice -> unlocks directly into the account
 * - Already-owned voice -> mints a 1-time redeemable gift code for that voice
 */
export function computeVoiceChestOdds(ownedVoiceIds = []) {
  const ownedSet = new Set(
    (Array.isArray(ownedVoiceIds) ? ownedVoiceIds : []).map((v) => String(v || '').trim()),
  );
  const totalWeight = VOICE_CHEST_POOL.reduce((sum, item) => sum + item.weight, 0);
  return VOICE_CHEST_POOL.map((item) => {
    const owned = ownedSet.has(item.voiceId);
    const dropChancePct =
      totalWeight <= 0
        ? 0
        : Math.round(((item.weight / totalWeight) * 100) * 10) / 10;
    return {
      ...item,
      owned,
      dropChancePct,
    };
  });
}

/**
 * Cryptographically picks a random voice from all 5 items in `VOICE_CHEST_POOL`
 * using their fixed base weights (duplicates remain eligible and mint a 1-time gift code).
 */
export function pickRandomVoiceFromChest(
  ownedVoiceIdsOrFn = [],
  maybeRandomFloatFn = undefined,
) {
  const randomFloatFn =
    typeof ownedVoiceIdsOrFn === 'function'
      ? ownedVoiceIdsOrFn
      : typeof maybeRandomFloatFn === 'function'
        ? maybeRandomFloatFn
        : cryptoRandomFloat;

  const totalWeight = VOICE_CHEST_POOL.reduce((sum, item) => sum + item.weight, 0);
  const rand = Math.max(0, Math.min(0.999999999, Number(randomFloatFn()) || 0));
  let cursor = rand * totalWeight;
  for (const item of VOICE_CHEST_POOL) {
    cursor -= item.weight;
    if (cursor <= 0) return item;
  }
  return VOICE_CHEST_POOL[VOICE_CHEST_POOL.length - 1];
}

export function pickRandomUnownedVoiceFromChest(
  ownedVoiceIds = [],
  randomFloatFn = cryptoRandomFloat,
) {
  const ownedSet = new Set(
    (Array.isArray(ownedVoiceIds) ? ownedVoiceIds : []).map((v) => String(v || '').trim()),
  );
  const candidates = VOICE_CHEST_POOL.filter((item) => !ownedSet.has(item.voiceId));
  if (candidates.length === 0) return null;
  const totalWeight = candidates.reduce((sum, item) => sum + item.weight, 0);
  const rand = Math.max(0, Math.min(0.999999999, Number(randomFloatFn()) || 0));
  let cursor = rand * totalWeight;
  for (const item of candidates) {
    cursor -= item.weight;
    if (cursor <= 0) return item;
  }
  return candidates[candidates.length - 1];
}

export function mapVoiceChestHistoryRow(row, resolvedGiftCode = undefined) {
  const vid = String(row?.voice_id || '');
  const meta =
    VOICE_CHEST_POOL.find((p) => p.voiceId === vid) ||
    LEGACY_VOICE_CHEST_META[vid] ||
    VOICE_CHEST_POOL[0];
  const outcomeType = row?.outcome_type === 'duplicate_code' ? 'duplicate_code' : 'unlocked';
  const rawGift =
    resolvedGiftCode !== undefined
      ? resolvedGiftCode
      : row?.gift_code
        ? String(row.gift_code)
        : null;
  return {
    id: Number(row?.id || 0),
    voiceId: meta.voiceId,
    voiceNameVi: meta.nameVi,
    rarity: meta.rarity,
    rarityLabelVi: meta.rarityLabelVi,
    colorHex: meta.colorHex,
    thumbSrc: meta.thumbSrc,
    outcomeType,
    giftCode: outcomeType === 'duplicate_code' && rawGift ? String(rawGift) : null,
    codeRedeemed: Boolean(row?.redeemed_user_id),
    codeRedeemedAt: row?.redeemed_at ? String(row.redeemed_at) : null,
    spentGems: Number(row?.spent_gems || VOICE_CHEST_COST_GEMS),
    createdAt: String(row?.created_at || ''),
  };
}

const OFFICIAL_LESSON_RE = /^s([0-7])-l([1-7])$/;
const OFFICIAL_STAGE_RE = /^stage-([0-7])$/;

/**
 * Returns deterministic `YYYY-MM-DD` date string in Vietnam timezone (`UTC+7`, Asia/Ho_Chi_Minh).
 */
export function getVietnamDateYmd(nowMs = Date.now()) {
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const vnShiftedMs = safeMs + 7 * 3600 * 1000;
  return new Date(vnShiftedMs).toISOString().slice(0, 10);
}

/**
 * Computes day difference (`todayYmd - prevYmd`) between two `YYYY-MM-DD` strings.
 */
export function diffYmdDays(prevYmd, todayYmd) {
  if (!prevYmd || !todayYmd) return 999;
  if (prevYmd === todayYmd) return 0;
  const pMs = Date.parse(`${prevYmd}T00:00:00.000Z`);
  const tMs = Date.parse(`${todayYmd}T00:00:00.000Z`);
  if (!Number.isFinite(pMs) || !Number.isFinite(tMs)) return 999;
  return Math.round((tMs - pMs) / 86_400_000);
}

/**
 * Counts strictly verified official curriculum tiles completed by `profile`:
 * 56 official lessons (`s0-l1`..`s7-l7`) + 8 official stage bosses (`stage-0`..`stage-7`) = 64 tiles.
 */
export function evaluateCurriculumCompletion(profile) {
  const lessonsSet = new Set();
  const bossesSet = new Set();
  if (Array.isArray(profile?.completedLessonIds)) {
    for (const item of profile.completedLessonIds) {
      const s = String(item || '').trim();
      if (OFFICIAL_LESSON_RE.test(s)) lessonsSet.add(s);
    }
  }
  if (Array.isArray(profile?.completedBossStageIds)) {
    for (const item of profile.completedBossStageIds) {
      const s = String(item || '').trim();
      if (OFFICIAL_STAGE_RE.test(s)) bossesSet.add(s);
    }
  }
  const completedTiles = lessonsSet.size + bossesSet.size;
  return {
    completedLessons: lessonsSet.size,
    completedBosses: bossesSet.size,
    completedTiles,
    totalTiles: TOTAL_CURRICULUM_TILES,
    isFullCompleted: lessonsSet.size >= 56 && bossesSet.size >= 8,
  };
}

/**
 * Converts donated VND amount to awarded Gems:
 * - Minimum 10,000 VND -> 10 Gems
 * - Proportional 1,000 VND = 1 Gem (`20,000 -> 20`, `50,000 -> 50`)
 * - Transfers < 10,000 VND award 0 Gems.
 */
export function computeDonateGemsFromVnd(amountVnd) {
  const vnd = Math.floor(Number(amountVnd) || 0);
  if (vnd < SEPAY_MIN_DONATE_VND) return 0;
  return Math.floor(vnd / SEPAY_VND_PER_GEM);
}

/**
 * Formats bank-safe alphanumeric Gem transfer memo without spaces/hyphens so every VN banking app
 * preserves it intact AND so it stays 100% disjoint from Extension VIP (`DUCK123456` / `DC-123456`):
 * e.g. `DC-839201` -> `DCGEM839201`
 */
export function buildSepayTransferMemo(publicCode) {
  const raw = String(publicCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const suffix = raw.startsWith('DC') ? raw.slice(2) : raw;
  return `DCGEM${suffix}`;
}

export function normalizeSepayBankAccount(raw) {
  return String(raw ?? '')
    .replace(/[^A-Z0-9]/gi, '')
    .toUpperCase();
}

export function buildCanonicalSepayTxKey(payload) {
  const rawBodyId =
    payload?.id !== undefined && payload?.id !== null ? String(payload.id).trim() : '';
  const rawRefCode =
    payload?.referenceCode !== undefined && payload?.referenceCode !== null
      ? String(payload.referenceCode).trim()
      : '';
  if (rawBodyId && rawBodyId.length <= 64) {
    return `id:${rawBodyId}`;
  }
  if (rawRefCode && rawRefCode.length <= 64) {
    const gwNorm = String(payload?.gateway || 'unk').trim().toUpperCase().slice(0, 24) || 'UNK';
    return `ref:${gwNorm}:${rawRefCode}`;
  }
  return '';
}

/**
 * Returns `true` when a single transfer memo attempts "double-dipping" by embedding codes from
 * multiple billing channels (`DCGEM...` Web Gem Donate, `DUCK...`/`DC-...` Extension VIP,
 * or `DCV\d{6}` Android APK Video VIP), or multiple distinct `DCV\d{6}` codes in one transfer.
 */
export function hasConflictingDualSepayMemos(payloadOrText) {
  const combined =
    typeof payloadOrText === 'string'
      ? payloadOrText
      : [payloadOrText?.code, payloadOrText?.content, payloadOrText?.description]
          .filter(Boolean)
          .map((v) => String(v))
          .join(' ');
  const upper = combined.toUpperCase();
  const hasGemCode = /DCGEM[\s._-]*(?:DC[\s._-]*)?[0-9A-Z]{6}(?![0-9A-Z])/i.test(upper);
  const afterGem = upper.replace(/DCGEM[\s._-]*(?:DC[\s._-]*)?[0-9A-Z]{6}(?![0-9A-Z])/gi, ' ');

  const apkMatches = [...afterGem.matchAll(/(?<![A-Z0-9])DCV[\s._-]*(\d{6})(?!\d)/gi)].map(
    (m) => m[1],
  );
  const distinctApkCodes = new Set(apkMatches);
  if (distinctApkCodes.size > 1) return true;
  const hasApkVipCode = distinctApkCodes.size === 1;

  const afterApk = afterGem.replace(/(?<![A-Z0-9])DCV[\s._-]*\d{6}(?!\d)/gi, ' ');
  const hasExtVipCode =
    /\b(?:DUCK|DC)[\s._-]*\d{5,8}\b/.test(afterApk) ||
    /\bDUCK[\s._-]*(?=[A-Z0-9]{4,16}\b)[A-Z0-9]*\d[A-Z0-9]*\b/.test(afterApk);

  const channelCount = (hasGemCode ? 1 : 0) + (hasApkVipCode ? 1 : 0) + (hasExtVipCode ? 1 : 0);
  return channelCount >= 2;
}

/**
 * Returns `true` when a transfer memo belongs exclusively to DuckChess Chrome Extension VIP
 * (`DUCK123456` / `O5CH...-DUCK...`) with NO `DCGEM...` Web Gem Donate token, so the Web Gem
 * webhook cleanly ignores it without logging a false-alarm `unmatched_user` row.
 */
export function isExtensionVipOnlySepayPayload(payloadOrText) {
  const combined =
    typeof payloadOrText === 'string'
      ? payloadOrText
      : [payloadOrText?.code, payloadOrText?.content, payloadOrText?.description]
          .filter(Boolean)
          .map((v) => String(v))
          .join(' ');
  const upper = combined.toUpperCase();
  const hasGemCode = /DCGEM[\s._-]*(?:DC[\s._-]*)?[0-9A-Z]{6}(?![0-9A-Z])/i.test(upper);
  if (hasGemCode) return false;
  return /\bDUCK[\s._-]*\d{4,10}\b/.test(upper) || /-[\s._]*DUCK[0-9A-Z]{4,12}\b/.test(upper);
}

/**
 * Extracts normalized `DC-XXXXXX` public code strictly from Gem-prefixed SePay webhook payloads
 * (`code`, `content`, `description`), preventing cross-crediting with Extension VIP webhooks.
 */
export function extractPublicCodeFromSepayPayload(payload) {
  const combined = [payload?.code, payload?.content, payload?.description]
    .filter(Boolean)
    .map((v) => String(v))
    .join(' ');
  if (hasConflictingDualSepayMemos(combined)) return null;
  const match = /DCGEM[\s._-]*(?:DC[\s._-]*)?([0-9A-Z]{6})(?![0-9A-Z])/i.exec(combined);
  if (!match) return null;
  return `DC-${match[1].toUpperCase()}`;
}

/**
 * Constant-time string comparison (UTF-8 bytes) to prevent timing attacks on SePay Webhook API Key.
 */
export function timingSafeEqualText(a, b) {
  const enc = new TextEncoder();
  const aBytes = enc.encode(String(a ?? ''));
  const bBytes = enc.encode(String(b ?? ''));
  const len = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < len; i += 1) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

/**
 * Verifies SePay Webhook `Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>` header (fail-closed!).
 */
export function verifySepayWebhookAuthHeader(authHeader, configuredApiKey) {
  const secret = String(configuredApiKey || '').trim();
  if (!secret || secret.length < 16) {
    return { ok: false, statusCode: 503, error: 'SePay webhook secret is not configured.' };
  }
  const raw = String(authHeader || '').trim();
  if (!raw) {
    return { ok: false, statusCode: 401, error: 'Missing Authorization header.' };
  }
  const m = /^(?:Apikey|Bearer)\s+(.+)$/i.exec(raw);
  const candidate = m ? m[1].trim() : raw;
  if (!timingSafeEqualText(candidate, secret)) {
    return { ok: false, statusCode: 401, error: 'Invalid SePay webhook API key.' };
  }
  return { ok: true, statusCode: 200 };
}

/**
 * Builds public SePay VietQR client configuration for a logged-in user (never exposes webhook secret!).
 */
export function buildSepayDonateClientConfig(envLike = {}, publicCode = '') {
  const bankCode = String(envLike?.SEPAY_BANK_CODE || '').trim();
  const accountNumber = String(envLike?.SEPAY_ACCOUNT_NUMBER || '').trim();
  const accountHolder = String(envLike?.SEPAY_ACCOUNT_HOLDER || '').trim();
  const transferMemo = buildSepayTransferMemo(publicCode);
  const configured = Boolean(bankCode && accountNumber);

  return {
    configured,
    bankCode: configured ? bankCode : '',
    accountNumber: configured ? accountNumber : '',
    accountHolder: configured ? accountHolder : '',
    transferMemo,
    minAmountVnd: SEPAY_MIN_DONATE_VND,
    vndPerGem: SEPAY_VND_PER_GEM,
    presetAmountsVnd: [10_000, 20_000, 50_000, 100_000],
  };
}

/**
 * Builds dynamic SePay VietQR image URL (`https://qr.sepay.vn/img?...`).
 */
export function buildSepayQrImageUrl({ bankCode, accountNumber, amountVnd, transferMemo }) {
  const bank = String(bankCode || '').trim();
  const acc = String(accountNumber || '').trim();
  if (!bank || !acc) return '';
  const amt = Math.max(SEPAY_MIN_DONATE_VND, Math.floor(Number(amountVnd) || SEPAY_MIN_DONATE_VND));
  const params = new URLSearchParams({
    acc,
    bank,
    amount: String(amt),
    des: String(transferMemo || '').trim(),
    template: 'compact',
  });
  return `https://qr.sepay.vn/img?${params.toString()}`;
}
