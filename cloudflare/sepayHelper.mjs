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
export const TOTAL_CURRICULUM_TILES = 64; // 8 stages × (7 lessons + 1 boss)
export const VOICE_CHEST_COST_GEMS = 10;

export const VOICE_CHEST_POOL = [
  {
    voiceId: 'mahiru',
    nameVi: 'Trợ Lý Mahiru',
    rarity: 'milspec',
    rarityLabelVi: 'Tinh Anh',
    colorHex: '#38BDF8',
    weight: 24,
    thumbSrc: '/assets/chest/voices/mahiru.png',
    taglineVi: 'Giọng trợ lý học đường dịu dàng, chuẩn mực và rõ chữ',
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
    nameVi: 'Quỷ Kiếm Aatrox',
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
 * Computes transparent knockout drop probabilities across all 5 special voices
 * (owned voices have 0% repeat chance — 100% guaranteed unowned voice on every chest!).
 */
export function computeVoiceChestOdds(ownedVoiceIds = []) {
  const ownedSet = new Set(
    (Array.isArray(ownedVoiceIds) ? ownedVoiceIds : []).map((v) => String(v || '').trim()),
  );
  const unownedTotalWeight = VOICE_CHEST_POOL.reduce(
    (sum, item) => sum + (ownedSet.has(item.voiceId) ? 0 : item.weight),
    0,
  );
  return VOICE_CHEST_POOL.map((item) => {
    const owned = ownedSet.has(item.voiceId);
    const dropChancePct =
      owned || unownedTotalWeight <= 0
        ? 0
        : Math.round(((item.weight / unownedTotalWeight) * 100) * 10) / 10;
    return {
      ...item,
      owned,
      dropChancePct,
    };
  });
}

/**
 * Cryptographically picks a random unowned voice from `VOICE_CHEST_POOL`.
 * Returns `null` if the user already owns all 5 voices.
 */
export function pickRandomVoiceFromChest(ownedVoiceIds = [], randomFloatFn = cryptoRandomFloat) {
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

/**
 * Extracts normalized `DC-XXXXXX` public code strictly from Gem-prefixed SePay webhook payloads
 * (`code`, `content`, `description`), preventing cross-crediting with Extension VIP webhooks.
 */
export function extractPublicCodeFromSepayPayload(payload) {
  const combined = [payload?.code, payload?.content, payload?.description]
    .filter(Boolean)
    .map((v) => String(v))
    .join(' ');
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
