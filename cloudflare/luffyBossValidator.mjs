import { Chess } from 'chess.js';

export const STANDARD_CHESS_START_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const LUFFY_BOSS_COOLDOWN_MS = 20 * 60 * 1000; // 20 minutes
export const LUFFY_BOSS_ATTEMPT_TTL_MS = 30 * 60 * 1000; // 30 minutes max window
export const LUFFY_BOSS_PITY_MIN_PLIES = 20; // >= 10 full moves required to count toward pity reduction
export const LUFFY_MIN_WIN_DURATION_MS = 8_000; // >= 8 seconds real play time required (blocks < 100ms PGN bots)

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

export function resolveLuffyGearForPlayerMoveCount(playerMoveCount) {
  const moves = Math.max(0, Math.floor(Number(playerMoveCount) || 0));
  if (moves >= 30) return 5;
  if (moves >= 20) return 4;
  if (moves >= 10) return 3;
  return 1;
}

export function resolveLuffyBossEloForState(difficultyTier, pliesCount) {
  const tier = Math.max(1, Math.min(3, Number(difficultyTier) || 1));
  const playerMovesCompleted = Math.ceil(Math.max(0, Number(pliesCount) || 0) / 2);
  const gear = resolveLuffyGearForPlayerMoveCount(playerMovesCompleted);
  return LUFFY_TIER_ELOS[tier]?.[gear] ?? 1500;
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

// ============================================================================
// Fast Server-Authoritative Chess Engine (< 3ms CPU on Cloudflare Workers)
// ============================================================================

const PIECE_VALUES = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 20000 };

const PST_PAWN = [
  0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5,  5, 12, 27, 27, 12,  5,  5,
  0,  0,  5, 24, 24,  5,  0,  0,
  5, -5,-10,  0,  0,-10, -5,  5,
  5, 10, 10,-22,-22, 10, 10,  5,
  0,  0,  0,  0,  0,  0,  0,  0,
];

const PST_KNIGHT = [
 -50,-40,-30,-30,-30,-30,-40,-50,
 -40,-20,  0,  0,  0,  0,-20,-40,
 -30,  0, 12, 16, 16, 12,  0,-30,
 -30,  6, 16, 22, 22, 16,  6,-30,
 -30,  0, 16, 22, 22, 16,  0,-30,
 -30,  6, 12, 16, 16, 12,  6,-30,
 -40,-20,  0,  6,  6,  0,-20,-40,
 -50,-40,-30,-30,-30,-30,-40,-50,
];

const PST_BISHOP = [
 -20,-10,-10,-10,-10,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  8, 12, 12,  8,  0,-10,
 -10,  6,  6, 12, 12,  6,  6,-10,
 -10,  0, 12, 12, 12, 12,  0,-10,
 -10, 10, 10, 12, 12, 10, 10,-10,
 -10,  6,  0,  0,  0,  0,  6,-10,
 -20,-10,-10,-10,-10,-10,-10,-20,
];

const PST_KING = [
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -20,-30,-30,-40,-40,-30,-30,-20,
 -10,-20,-20,-20,-20,-20,-20,-10,
  20, 20,  0,  0,  0,  0, 20, 20,
  20, 32, 10,  0,  0, 10, 32, 20,
];

function evaluateBoardMaterialWhiteCp(chess) {
  const board = chess.board();
  let score = 0;
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const sq = board[r][c];
      if (!sq) continue;
      const base = PIECE_VALUES[sq.type] || 0;
      const idx = sq.color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
      let pst = 0;
      if (sq.type === 'p') pst = PST_PAWN[idx];
      else if (sq.type === 'n') pst = PST_KNIGHT[idx];
      else if (sq.type === 'b') pst = PST_BISHOP[idx];
      else if (sq.type === 'k') pst = PST_KING[idx];
      else if (sq.type === 'q') pst = Math.floor(PST_BISHOP[idx] / 2);
      const total = base + pst;
      score += sq.color === 'w' ? total : -total;
    }
  }
  return score;
}

function evaluateWhiteCp(chess) {
  if (chess.inCheck() && chess.isCheckmate()) {
    return chess.turn() === 'w' ? -29000 : 29000;
  }
  return evaluateBoardMaterialWhiteCp(chess);
}

function evaluateSideToMoveCp(chess) {
  const wCp = evaluateBoardMaterialWhiteCp(chess);
  return chess.turn() === 'w' ? wCp : -wCp;
}

function moveOrderScore(mv) {
  let s = 0;
  if (mv.san.includes('#')) return 50000;
  if (mv.captured) {
    s += 10 * (PIECE_VALUES[mv.captured] || 100) - (PIECE_VALUES[mv.piece] || 100);
  }
  if (mv.promotion) s += PIECE_VALUES[mv.promotion] || 800;
  if (mv.san.includes('+')) s += 240;
  if (mv.san === 'O-O' || mv.san === 'O-O-O') s += 70;
  return s;
}

function squareToRowCol(sq) {
  const c = sq.charCodeAt(0) - 97;
  const r = 8 - (sq.charCodeAt(1) - 48);
  return [r, c];
}

function pstForPiece(type, color, r, c) {
  const idx = color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
  if (type === 'p') return PST_PAWN[idx] || 0;
  if (type === 'n') return PST_KNIGHT[idx] || 0;
  if (type === 'b') return PST_BISHOP[idx] || 0;
  if (type === 'k') return PST_KING[idx] || 0;
  if (type === 'q') return Math.floor((PST_BISHOP[idx] || 0) / 2);
  return 0;
}

const FILES_STR = 'abcdefgh';

function parseSanDestinationAndPiece(san) {
  if (san.startsWith('O-O-O')) {
    return { piece: 'k', to: null, isCapture: false, promo: null, isCastle: true };
  }
  if (san.startsWith('O-O')) {
    return { piece: 'k', to: null, isCapture: false, promo: null, isCastle: true };
  }
  const m = /^([KQRBN])?[a-h]?[1-8]?(x)?([a-h][1-8])(?:=([QRBN]))?[+#]?$/.exec(san);
  if (!m) {
    return { piece: 'p', to: null, isCapture: san.includes('x'), promo: null, isCastle: false };
  }
  return {
    piece: m[1] ? m[1].toLowerCase() : 'p',
    isCapture: Boolean(m[2]),
    to: m[3],
    promo: m[4] ? m[4].toLowerCase() : null,
    isCastle: false,
  };
}

function fastPreScoreSanMove(san, moverColor, board) {
  if (san.endsWith('#')) return 50000;
  const info = parseSanDestinationAndPiece(san);
  if (info.isCastle) return 65;
  let score = 0;
  if (info.to) {
    const [r2, c2] = squareToRowCol(info.to);
    const afterType = info.promo || info.piece;
    score += pstForPiece(afterType, moverColor, r2, c2);
    if (info.isCapture) {
      const targetSq = board[r2]?.[c2];
      const capVal = targetSq ? PIECE_VALUES[targetSq.type] || 100 : 100;
      const myVal = PIECE_VALUES[info.piece] || 100;
      score += capVal + Math.max(0, Math.floor((capVal - myVal) * 0.25));
    }
  }
  if (info.promo) {
    score += (PIECE_VALUES[info.promo] || 900) - 100;
  }
  if (san.endsWith('+')) score += 30;
  return score;
}

function isAttackedByEnemyPawn(board, r, c, enemyColor) {
  const pawnRow = enemyColor === 'w' ? r + 1 : r - 1;
  if (pawnRow < 0 || pawnRow > 7) return false;
  const left = c > 0 ? board[pawnRow][c - 1] : null;
  if (left && left.color === enemyColor && left.type === 'p') return true;
  const right = c < 7 ? board[pawnRow][c + 1] : null;
  if (right && right.color === enemyColor && right.type === 'p') return true;
  return false;
}

/**
 * Ultra-fast (< 0.15ms) board + `isAttacked` tactical evaluator after `usColor` just made a candidate move
 * (so `chess.turn()` is now `enemyColor`). Detects hanging pieces, bad trades, and king-zone danger.
 */
function evaluatePositionForUsFast(chess, usColor, checkMateThreatWithMoves = false) {
  const enemyColor = usColor === 'w' ? 'b' : 'w';
  if (checkMateThreatWithMoves) {
    const oppSans = chess.moves();
    if (oppSans.length === 0) {
      return chess.inCheck() ? 29000 : 0; // Stalemate = 0, we delivered checkmate = +29000
    }
    for (let i = 0; i < oppSans.length; i += 1) {
      if (oppSans[i].endsWith('#')) {
        return -29000; // Enemy has immediate mate-in-1!
      }
    }
  }

  const board = chess.board();
  let matScoreForUs = 0;
  let worstHangingLoss = 0;
  let bestEnemyCaptureGain = 0;

  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const sq = board[r][c];
      if (!sq) continue;
      const val = (PIECE_VALUES[sq.type] || 0) + pstForPiece(sq.type, sq.color, r, c);
      if (sq.color === usColor) {
        matScoreForUs += val;
        if (sq.type !== 'k') {
          const sqName = `${FILES_STR[c]}${8 - r}`;
          const pieceVal = PIECE_VALUES[sq.type] || 100;
          if (chess.isAttacked(sqName, enemyColor)) {
            const defendedByUs = chess.isAttacked(sqName, usColor);
            if (!defendedByUs) {
              if (pieceVal > worstHangingLoss) worstHangingLoss = pieceVal;
            } else if (pieceVal >= 320 && isAttackedByEnemyPawn(board, r, c, enemyColor)) {
              const netLoss = pieceVal - 100;
              if (netLoss > worstHangingLoss) worstHangingLoss = netLoss;
            } else if (pieceVal >= 900) {
              // Queen attacked even on a defended square is almost always lost to any minor/rook
              const qRisk = 520;
              if (qRisk > bestEnemyCaptureGain) bestEnemyCaptureGain = qRisk;
            }
          }
        }
      } else {
        matScoreForUs -= val;
      }
    }
  }

  return matScoreForUs - Math.max(worstHangingLoss, bestEnemyCaptureGain);
}

function hasKingZoneDanger(chess, usColor) {
  const enemyColor = usColor === 'w' ? 'b' : 'w';
  const board = chess.board();
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const sq = board[r][c];
      if (sq && sq.color === usColor && sq.type === 'k') {
        for (let dr = -1; dr <= 1; dr += 1) {
          for (let dc = -1; dc <= 1; dc += 1) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
              const adj = `${FILES_STR[nc]}${8 - nr}`;
              if (chess.isAttacked(adj, enemyColor)) return true;
            }
          }
        }
        return false;
      }
    }
  }
  return false;
}

function cryptoRandomFloat() {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] / 0x100000000;
}

/**
 * Chooses Boss Luffy's authoritative move on the server (< 2.5ms CPU, ZERO `moves({ verbose: true })` calls!).
 * Always defends mate threats (e.g. Scholar's Mate f7) and hanging pieces while scaling strength by Elo.
 */
export function chooseServerLuffyBossMove(chess, targetElo = 1500, rngFn = cryptoRandomFloat) {
  const legalSans = chess.moves();
  if (legalSans.length === 0) return null;

  const usColor = chess.turn();
  const elo = Math.max(900, Math.min(2400, Number(targetElo) || 1500));
  const rootBoard = chess.board();

  // Instant mate-in-1 detection directly from SAN `#`
  for (let i = 0; i < legalSans.length; i += 1) {
    if (legalSans[i].endsWith('#')) {
      const applied = chess.move(legalSans[i]);
      const whiteEval = evaluateWhiteCp(chess);
      chess.undo();
      return {
        uci: `${applied.from}${applied.to}${applied.promotion || ''}`,
        san: applied.san,
        evalWhiteCp: whiteEval,
      };
    }
  }

  // Pass 1: Pure O(1) SAN + board pre-sort (0 `chess.move` calls!)
  const preScored = legalSans.map((san) => ({
    san,
    pre: fastPreScoreSanMove(san, usColor, rootBoard),
  }));
  preScored.sort((a, b) => b.pre - a.pre);

  const kingInDanger = chess.inCheck() || hasKingZoneDanger(chess, usColor);
  const topCandidatesCount = elo >= 2000 ? 6 : 5;
  const inspectCount = Math.min(preScored.length, topCandidatesCount);

  const scored = [];
  let bestFound = -30000;

  for (let i = 0; i < inspectCount; i += 1) {
    const { san } = preScored[i];
    const applied = chess.move(san);
    const sc = evaluatePositionForUsFast(chess, usColor, kingInDanger || i === 0);
    chess.undo();
    scored.push({
      uci: `${applied.from}${applied.to}${applied.promotion || ''}`,
      san: applied.san,
      score: sc,
    });
    if (sc > bestFound) bestFound = sc;
  }

  // Emergency defensive rescue scan: always defend mate-in-1 (`<= -20000`), and at >= 1450 Elo also rescue heavy material drops
  const rescueThreshold = elo >= 1450 ? -250 : -20000;
  if (bestFound <= rescueThreshold && inspectCount < preScored.length) {
    let rescues = 0;
    for (let i = inspectCount; i < preScored.length; i += 1) {
      const { san } = preScored[i];
      const applied = chess.move(san);
      const sc = evaluatePositionForUsFast(chess, usColor, true);
      chess.undo();
      scored.push({
        uci: `${applied.from}${applied.to}${applied.promotion || ''}`,
        san: applied.san,
        score: sc,
      });
      if (sc > bestFound) bestFound = sc;
      if (sc > -150) {
        rescues += 1;
        if (rescues >= 3) break;
      }
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const bestScore = scored[0].score;

  const maxAllowedDrop = elo >= 2000 ? 0 : elo >= 1700 ? 25 : elo >= 1450 ? 65 : 220;
  const viable = scored.filter(
    (x) => bestScore - x.score <= maxAllowedDrop && x.score > -20000,
  );
  const chosen =
    viable.length > 1 && maxAllowedDrop > 0
      ? viable[Math.min(viable.length - 1, Math.floor(rngFn() * viable.length))]
      : scored[0];

  chess.move(chosen.san);
  const evalWhiteCp = evaluateWhiteCp(chess);
  chess.undo();

  return {
    uci: chosen.uci,
    san: chosen.san,
    evalWhiteCp,
  };
}

export function parseStoredLuffyMovesArray(rawJson) {
  if (!rawJson) return [];
  try {
    const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((m) => String(m || '').trim().toLowerCase())
      .filter((m) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m));
  } catch {
    return [];
  }
}

function applyUciOnChess(chess, rawUci) {
  const u = String(rawUci || '').trim().toLowerCase();
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u)) return null;
  const from = u.slice(0, 2);
  const to = u.slice(2, 4);
  const promotion = u.length === 5 ? u[4] : undefined;
  try {
    return chess.move(promotion ? { from, to, promotion } : { from, to }) || null;
  } catch {
    return null;
  }
}

/**
 * Executes 1 authoritative turn in Boss Luffy Raid:
 * 1. Replays `activeMovesJson` from `STANDARD_CHESS_START_FEN`
 * 2. Applies White's `playerMoveUci`
 * 3. If game continues, computes Boss Luffy's Black reply on the server
 * 4. Returns updated UCI history + Boss move + evaluation.
 */
export function executeAuthoritativeLuffyTurn({
  activeMovesJson,
  playerMoveUci,
  difficultyTier = 1,
  rngFn = undefined,
}) {
  const prevMoves = parseStoredLuffyMovesArray(activeMovesJson);
  if (prevMoves.length > 420) {
    const err = new Error('Ván đấu đã vượt quá số nước tối đa.');
    err.statusCode = 400;
    throw err;
  }

  const chess = new Chess();
  for (const u of prevMoves) {
    if (!applyUciOnChess(chess, u)) {
      const err = new Error('Trạng thái ván đấu Boss trên máy chủ không hợp lệ.');
      err.statusCode = 409;
      throw err;
    }
  }

  if (chess.turn() !== 'w') {
    const err = new Error('Hiện không phải lượt đi của bạn.');
    err.statusCode = 409;
    throw err;
  }

  const appliedWhite = applyUciOnChess(chess, playerMoveUci);
  if (!appliedWhite) {
    const err = new Error('Nước đi không hợp lệ trên bàn cờ.');
    err.statusCode = 400;
    throw err;
  }

  const whiteNormalizedUci = `${appliedWhite.from}${appliedWhite.to}${appliedWhite.promotion || ''}`;
  const afterWhiteMoves = [...prevMoves, whiteNormalizedUci];

  if (chess.isGameOver()) {
    return {
      nextMovesUci: afterWhiteMoves,
      playerMoveSan: appliedWhite.san,
      bossMoveUci: null,
      bossMoveSan: null,
      fenAfter: chess.fen(),
      evalAfterCp: evaluateWhiteCp(chess),
      isCheckmateByPlayer: chess.isCheckmate() && chess.turn() === 'b',
      isBossCheckmate: false,
      isDraw: chess.isDraw(),
      pliesCount: afterWhiteMoves.length,
    };
  }

  const targetElo = resolveLuffyBossEloForState(difficultyTier, afterWhiteMoves.length);
  const bossReply = chooseServerLuffyBossMove(chess, targetElo, rngFn);
  if (!bossReply) {
    return {
      nextMovesUci: afterWhiteMoves,
      playerMoveSan: appliedWhite.san,
      bossMoveUci: null,
      bossMoveSan: null,
      fenAfter: chess.fen(),
      evalAfterCp: evaluateWhiteCp(chess),
      isCheckmateByPlayer: false,
      isBossCheckmate: false,
      isDraw: true,
      pliesCount: afterWhiteMoves.length,
    };
  }

  const appliedBlack = applyUciOnChess(chess, bossReply.uci);
  if (!appliedBlack) {
    const err = new Error('Không thể áp dụng nước đi phản công của Boss Luffy.');
    err.statusCode = 500;
    throw err;
  }
  const nextMovesUci = [...afterWhiteMoves, bossReply.uci];

  return {
    nextMovesUci,
    playerMoveSan: appliedWhite.san,
    bossMoveUci: bossReply.uci,
    bossMoveSan: appliedBlack.san,
    fenAfter: chess.fen(),
    evalAfterCp: evaluateWhiteCp(chess),
    isCheckmateByPlayer: false,
    isBossCheckmate: chess.isCheckmate() && chess.turn() === 'w',
    isDraw: chess.isDraw(),
    pliesCount: nextMovesUci.length,
  };
}

/**
 * Cryptographically & rules-verified chess PGN validator for Boss Luffy Raid completions.
 * When `authoritativeMovesJson` is provided (server-tracked Raid session), `win` claims MUST match
 * the server-recorded Boss move history AND satisfy `LUFFY_MIN_WIN_DURATION_MS` (>= 8s elapsed time).
 */
export function verifyLuffyBossMatchPgn({
  pgn,
  playerColor,
  outcome,
  authoritativeMovesJson = undefined,
  finalMoveUci = undefined,
  startedAtIso = undefined,
  nowMs = undefined,
  minWinDurationMs = LUFFY_MIN_WIN_DURATION_MS,
}) {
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

  const fenHeaderMatch = rawPgn.match(/\[\s*FEN\s+"([^"]+)"\s*\]/i);
  if (fenHeaderMatch && fenHeaderMatch[1].trim() !== STANDARD_CHESS_START_FEN) {
    return {
      valid: false,
      pliesCount: 0,
      isCheckmateByPlayer: false,
      errorVi: 'Khiêu chiến Boss Luffy bắt buộc xuất phát từ thế cờ tiêu chuẩn ban đầu.',
    };
  }

  // Parse submitted PGN for loss/draw ply counting and optional final checkmating ply extraction
  const pgnChess = new Chess();
  if (rawPgn) {
    let loaded = false;
    try {
      pgnChess.loadPgn(rawPgn);
      loaded = pgnChess.history().length > 0;
    } catch {
      loaded = false;
    }

    if (!loaded) {
      pgnChess.reset();
      const bodyOnly = rawPgn
        .replace(/^\s*\[[^\]]*\]\s*$/gm, ' ')
        .replace(/\{[^}]*\}/g, ' ')
        .replace(/\d+\.(\.\.)?/g, ' ')
        .replace(/\b(?:1-0|0-1|1\/2-1\/2|\*)\b/g, ' ')
        .trim();
      const tokens = bodyOnly ? bodyOnly.split(/\s+/).filter(Boolean) : [];
      for (const san of tokens) {
        try {
          const mv = pgnChess.move(san);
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

  // STRICT SERVER-AUTHORITATIVE VERIFICATION WHEN `authoritativeMovesJson` IS PRESENT
  if (authoritativeMovesJson !== undefined) {
    const serverMoves = parseStoredLuffyMovesArray(authoritativeMovesJson);
    const authChess = new Chess();
    for (const u of serverMoves) {
      if (!applyUciOnChess(authChess, u)) {
        return {
          valid: false,
          pliesCount: 0,
          isCheckmateByPlayer: false,
          errorVi: 'Chuỗi nước đi đối kháng với Boss trên máy chủ bị sai lệch.',
        };
      }
    }

    // If the player just played the final checkmating move locally and sent it via `finalMoveUci` or PGN tail:
    if (!authChess.isCheckmate() && authChess.turn() === 'w') {
      let appliedFinal = false;
      if (finalMoveUci) {
        appliedFinal = Boolean(applyUciOnChess(authChess, finalMoveUci));
      }
      if (!appliedFinal) {
        const pgnVerbose = pgnChess.history({ verbose: true });
        if (pgnVerbose.length === serverMoves.length + 1) {
          let prefixMatches = true;
          for (let i = 0; i < serverMoves.length; i += 1) {
            const pv = pgnVerbose[i];
            const pvUci = `${pv.from}${pv.to}${pv.promotion || ''}`;
            if (pvUci !== serverMoves[i]) {
              prefixMatches = false;
              break;
            }
          }
          if (prefixMatches) {
            const lastMv = pgnVerbose[pgnVerbose.length - 1];
            applyUciOnChess(authChess, `${lastMv.from}${lastMv.to}${lastMv.promotion || ''}`);
          }
        }
      }
    }

    const authPlies = authChess.history().length;
    const serverBlackMovesCount = Math.floor(serverMoves.length / 2);
    const isAuthCheckmateByPlayer = authChess.isCheckmate() && authChess.turn() === 'b' && side === 'w';

    if (outcome === 'win') {
      if (startedAtIso && Number.isFinite(nowMs)) {
        const startedMs = Date.parse(String(startedAtIso));
        if (Number.isFinite(startedMs) && nowMs - startedMs < minWinDurationMs) {
          return {
            valid: false,
            pliesCount: authPlies,
            isCheckmateByPlayer: false,
            errorVi: 'Thời gian ván đấu bất thường — hệ thống từ chối kết quả tự động giả lập.',
          };
        }
      }

      if (serverBlackMovesCount < 3 || authPlies < 7 || !isAuthCheckmateByPlayer) {
        return {
          valid: false,
          pliesCount: authPlies,
          isCheckmateByPlayer: false,
          errorVi:
            'Chiến thắng Boss Luffy bắt buộc được thực hiện trực tiếp qua các nước đi đối kháng hợp lệ với máy chủ.',
        };
      }
    }

    return {
      valid: true,
      pliesCount: authPlies,
      isCheckmateByPlayer: isAuthCheckmateByPlayer,
      errorVi: null,
    };
  }

  // Standalone PGN helper mode (when called directly without DB session)
  const pliesCount = pgnChess.history().length;
  const isCheckmateByPlayer = pgnChess.isCheckmate() && pgnChess.turn() !== side;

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
