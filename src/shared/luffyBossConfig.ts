import type { BotPersonalityId } from './types';

export type LuffyGearPhase = 1 | 3 | 4 | 5;

export type LuffyDifficultyTier = 1 | 2 | 3;

export const LUFFY_RAID_CLOCK_SEC = 300; // 5 minutes (no increment)
export const LUFFY_RAID_COOLDOWN_SEC = 1200; // 20 minutes between challenges
export const LUFFY_GEAR_FREEZE_MS = 1850; // Freeze player clock during Gear transformation banner
export const LUFFY_PITY_MIN_PLIES = 20; // Must play >= 10 full moves (20 plies) to count toward pity reduction

export interface LuffyGearSpec {
  gear: LuffyGearPhase;
  nameVi: string;
  shortVi: string;
  titleVi: string;
  avatarSrc: string;
  bannerSrc: string;
  accentHex: string;
  glowRgba: string;
  personality: BotPersonalityId;
  unlockMove: number;
  transformCalloutVi: string;
}

export const LUFFY_GEAR_SPECS: Record<LuffyGearPhase, LuffyGearSpec> = {
  1: {
    gear: 1,
    nameVi: 'Luffy Mũ Rơm',
    shortVi: 'Thường',
    titleVi: 'Thuyền Trưởng Băng Mũ Rơm',
    avatarSrc: '/assets/bosses/luffy/gear1-avatar.jpg',
    bannerSrc: '/assets/bosses/luffy/gear1-avatar.jpg',
    accentHex: '#F59E0B',
    glowRgba: 'rgba(245, 158, 11, 0.35)',
    personality: 'tricky',
    unlockMove: 1,
    transformCalloutVi: 'Tới đây nào! Xem cậu trụ được bao lâu trên bàn cờ 5 phút này!',
  },
  3: {
    gear: 3,
    nameVi: 'Luffy · Gear 3',
    shortVi: 'Gear 3',
    titleVi: 'Cú Đấm Khổng Lồ Nghiền Ép Trung Tâm',
    avatarSrc: '/assets/bosses/luffy/gear3-avatar.jpg',
    bannerSrc: '/assets/bosses/luffy/gear3-banner.jpg',
    accentHex: '#FB7185',
    glowRgba: 'rgba(251, 113, 133, 0.42)',
    personality: 'aggressive',
    unlockMove: 10,
    transformCalloutVi: 'Bắt đầu nóng người lên rồi đấy! GEAR 3! Cú đấm khổng lồ nghiền ép trung tâm!',
  },
  4: {
    gear: 4,
    nameVi: 'Luffy · Gear 4',
    shortVi: 'Gear 4',
    titleVi: 'Bọc Haki Vũ Trang · Tốc Độ Nhân Đôi',
    avatarSrc: '/assets/bosses/luffy/gear4-avatar.jpg',
    bannerSrc: '/assets/bosses/luffy/gear4-banner.png',
    accentHex: '#EF4444',
    glowRgba: 'rgba(239, 68, 68, 0.48)',
    personality: 'aggressive',
    unlockMove: 20,
    transformCalloutVi: 'Không nương tay nữa! Bọc Haki Vũ Trang... GEAR 4! Áp lực tấn công tăng gấp đôi!',
  },
  5: {
    gear: 5,
    nameVi: 'Luffy · Gear 5',
    shortVi: 'Gear 5',
    titleVi: 'Thức Tỉnh Nika · Trống Giải Phóng',
    avatarSrc: '/assets/bosses/luffy/gear5-avatar.jpg',
    bannerSrc: '/assets/bosses/luffy/gear5-banner.jpg',
    accentHex: '#E9D5FF',
    glowRgba: 'rgba(192, 132, 252, 0.55)',
    personality: 'coach',
    unlockMove: 30,
    transformCalloutVi: 'Trống Giải Phóng vang lên rồi! GEAR 5! Giờ cả bàn cờ này là sân chơi tự do của tớ!',
  },
};

export const LUFFY_GEAR_ORDER: readonly LuffyGearPhase[] = [1, 3, 4, 5];

/**
 * Dynamic Difficulty Scaling (Pity / Mercy Curve):
 * - Tier 1 (Attempts #1–2, validFailCount 0–1): 1500 -> 1700 -> 2000 -> 2300 Elo (Full Power)
 * - Tier 2 (Attempts #3–4, validFailCount 2–3): 1250 -> 1450 -> 1700 -> 1950 Elo (Boss Fatigued)
 * - Tier 3 (Attempts #5+,  validFailCount >= 4): 1000 -> 1250 -> 1500 -> 1750 Elo (Starts at 1000 Elo)
 */
export const LUFFY_TIER_GEAR_ELOS: Record<
  LuffyDifficultyTier,
  Record<LuffyGearPhase, number>
> = {
  1: { 1: 1500, 3: 1700, 4: 2000, 5: 2300 },
  2: { 1: 1250, 3: 1450, 4: 1700, 5: 1950 },
  3: { 1: 1000, 3: 1250, 4: 1500, 5: 1750 },
};

export const LUFFY_TIER_LABELS: Record<
  LuffyDifficultyTier,
  { badgeVi: string; descVi: string; colorHex: string }
> = {
  1: {
    badgeVi: '100% Sức Mạnh · Tứ Hoàng',
    descVi: 'Khởi đầu 1500 → Gear 3 (1700) → Gear 4 (2000) → Gear 5 (2300)',
    colorHex: '#F59E0B',
  },
  2: {
    badgeVi: 'Luffy Thấm Mệt (Lần 3+)',
    descVi: 'Khởi đầu 1250 → Gear 3 (1450) → Gear 4 (1700) → Gear 5 (1950)',
    colorHex: '#FB923C',
  },
  3: {
    badgeVi: 'Luffy Đói Bụng (Lần 5+)',
    descVi: 'Khởi đầu 1000 → Gear 3 (1250) → Gear 4 (1500) → Gear 5 (1750)',
    colorHex: '#81B64C',
  },
};

export function computeLuffyDifficultyTier(validFailCount: number): LuffyDifficultyTier {
  const fails = Math.max(0, Math.floor(Number(validFailCount) || 0));
  if (fails >= 4) return 3;
  if (fails >= 2) return 2;
  return 1;
}

/**
 * Computes target Luffy Gear from full moves completed (`Math.floor(plyCount / 2)`)
 * and optional boss material deficit (so capturing Luffy's Queen early can trigger an enraged early Gear shift!).
 */
export function computeLuffyTargetGear(
  plyCount: number,
  bossMaterialDeficit = 0,
): LuffyGearPhase {
  const fullMoves = Math.floor(Math.max(0, plyCount) / 2);
  if (fullMoves >= 30 || (fullMoves >= 24 && bossMaterialDeficit >= 8)) {
    return 5;
  }
  if (fullMoves >= 20 || (fullMoves >= 13 && bossMaterialDeficit >= 6)) {
    return 4;
  }
  if (fullMoves >= 10 || (fullMoves >= 6 && bossMaterialDeficit >= 5)) {
    return 3;
  }
  return 1;
}

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

/**
 * Returns how many material points `bossSide` is currently trailing behind the player (0 if equal or ahead).
 */
export function computeBossMaterialDeficit(fen: string, bossSide: 'w' | 'b'): number {
  const boardPart = (fen || '').split(' ')[0] || '';
  let whitePts = 0;
  let blackPts = 0;
  for (const ch of boardPart) {
    const lower = ch.toLowerCase();
    const val = PIECE_VALUES[lower];
    if (!val) continue;
    if (ch === lower) {
      blackPts += val;
    } else {
      whitePts += val;
    }
  }
  const bossPts = bossSide === 'w' ? whitePts : blackPts;
  const playerPts = bossSide === 'w' ? blackPts : whitePts;
  return Math.max(0, playerPts - bossPts);
}
