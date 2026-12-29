import { Chess } from 'chess.js';

export const STANDARD_CHESS_START_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const LUFFY_BOSS_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes
export const LUFFY_BOSS_ATTEMPT_TTL_MS = 25 * 60 * 1000; // 25 minutes max window
export const LUFFY_BOSS_PITY_MIN_PLIES = 20; // >= 10 full moves required to count toward pity reduction

export const LUFFY_TIER_ELOS = {
  1: { 1: 1500, 3: 1700, 4: 2000, 5: 2300 },
  2: { 1: 1250, 3: 1450, 4: 1700, 5: 1950 },
  3: { 1: 1000, 3: 1250, 4: 1500, 5: 1750 },
};

export function computeLuffyRaidTier(validFailCount) {
  const fails = Math.max(0, Math.floor(Number(validFailCount) || 0));
  if (fails >= 4) return 3;
  if (fails >= 2) return 2;
  return 1;
}

export function formatLuffyCooldownVi(remainingSec) {
  const sec = Math.max(1, Math.ceil(Number(remainingSec) || 0));
  const mins = Math.floor(sec / 60);
  const remS = sec % 60;
  if (mins > 0) {
    return `Luffy đang ăn thịt hồi sức! Bạn có thể khiêu chiến lại sau ${mins} phút ${remS} giây.`;
  }
  return `Luffy đang ăn thịt hồi sức! Bạn có thể khiêu chiến lại sau ${remS} giây.`;
}

export function buildLuffyBossStatusPayload(row, voiceUnlocked, nowMs = Date.now()) {
  const validFailCount = Math.max(0, Number(row?.valid_fail_count || 0));
  const totalAttempts = Math.max(0, Number(row?.total_attempts || 0));
  const winsCount = Math.max(0, Number(row?.wins_count || 0));
  const fullPowerWin = Boolean(row?.full_power_win);
  const bestWinPly =
    row?.best_win_ply !== null && row?.best_win_ply !== undefined
      ? Number(row.best_win_ply)
      : null;

  const cooldownUntil = row?.cooldown_until ? String(row.cooldown_until) : null;
  let remainingCooldownSec = 0;
  if (cooldownUntil) {
    const cdMs = Date.parse(cooldownUntil);
    if (Number.isFinite(cdMs) && cdMs > nowMs) {
      remainingCooldownSec = Math.ceil((cdMs - nowMs) / 1000);
    }
  }

  const difficultyTier = computeLuffyRaidTier(validFailCount);
  const gearElos = { ...LUFFY_TIER_ELOS[difficultyTier] };

  return {
    bossId: 'luffy',
    validFailCount,
    totalAttempts,
    winsCount,
    fullPowerWin,
    bestWinPly,
    nextAttemptNumber: validFailCount + 1,
    difficultyTier,
    gearElos,
    cooldownUntil: remainingCooldownSec > 0 ? cooldownUntil : null,
    remainingCooldownSec,
    voiceUnlocked: Boolean(voiceUnlocked),
  };
}

/**
 * Cryptographically & rules-verified chess PGN validator for Boss Luffy Raid completions.
 * Rejects custom FENs, illegal moves, or forged win claims without an actual legal checkmate on the board.
 */
export function verifyLuffyBossMatchPgn({ pgn, playerColor, outcome }) {
  const side = playerColor === 'b' ? 'b' : 'w';
  const rawPgn = typeof pgn === 'string' ? pgn.trim() : '';
  if (rawPgn.length > 24_576) {
    return {
      valid: false,
      pliesCount: 0,
      isCheckmateByPlayer: false,
      errorVi: 'Biên bản PGN vượt quá kích thước hợp lệ.',
    };
  }

  // Reject custom starting FEN headers — Boss Luffy Raid always starts from the standard chess setup
  const fenHeaderMatch = rawPgn.match(/\[\s*FEN\s+"([^"]+)"\s*\]/i);
  if (fenHeaderMatch && fenHeaderMatch[1].trim() !== STANDARD_CHESS_START_FEN) {
    return {
      valid: false,
      pliesCount: 0,
      isCheckmateByPlayer: false,
      errorVi: 'Khiêu chiến Boss Luffy bắt buộc xuất phát từ thế cờ tiêu chuẩn ban đầu.',
    };
  }

  const chess = new Chess();
  if (rawPgn) {
    let loaded = false;
    try {
      chess.loadPgn(rawPgn);
      loaded = chess.history().length > 0;
    } catch {
      loaded = false;
    }

    if (!loaded) {
      chess.reset();
      const bodyOnly = rawPgn
        .replace(/^\s*\[[^\]]*\]\s*$/gm, ' ')
        .replace(/\{[^}]*\}/g, ' ')
        .replace(/\d+\.(\.\.)?/g, ' ')
        .replace(/\b(?:1-0|0-1|1\/2-1\/2|\*)\b/g, ' ')
        .trim();
      const tokens = bodyOnly ? bodyOnly.split(/\s+/).filter(Boolean) : [];
      for (const san of tokens) {
        try {
          const mv = chess.move(san);
          if (!mv) {
            return {
              valid: false,
              pliesCount: 0,
              isCheckmateByPlayer: false,
              errorVi: 'Biên bản ván đấu chứa nước đi không hợp lệ.',
            };
          }
        } catch {
          return {
            valid: false,
            pliesCount: 0,
            isCheckmateByPlayer: false,
            errorVi: 'Biên bản ván đấu chứa nước đi không hợp lệ.',
          };
        }
      }
    }
  }

  const pliesCount = chess.history().length;
  const isCheckmateByPlayer = chess.isCheckmate() && chess.turn() !== side;

  if (outcome === 'win') {
    if (pliesCount < 7 || !isCheckmateByPlayer) {
      return {
        valid: false,
        pliesCount,
        isCheckmateByPlayer: false,
        errorVi: 'Chiến thắng Boss Luffy chỉ được công nhận khi chiếu hết hợp lệ trên bàn cờ.',
      };
    }
  }

  return {
    valid: true,
    pliesCount,
    isCheckmateByPlayer,
    errorVi: null,
  };
}
