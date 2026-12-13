import type {
  AnalyzedMove,
  BoardThemeId,
  BotSpeed,
  EloAnchorId,
  EloPillar,
  EloTier,
  MoveQuality,
} from './types';

export const CONSENT_VERSION_VN = '2026.1-VN';

export const STORAGE_KEYS = {
  CURRENT_USER_ID: 'chesstutor_current_user_id_v1',
  USERS_MAP: 'chesstutor_users_map_v1',
  BOARD_THEME: 'chesstutor_board_theme_v1',
  LAST_CHESS_USERNAME: 'chesstutor_last_chess_username_v1',
  SESSION_TOKEN: 'duckchess_session_token_v1',
  LOCAL_MATCHES_FALLBACK: 'duckchess_local_matches_v1',
} as const;

export interface BoardThemeSpec {
  id: BoardThemeId;
  labelVi: string;
  lightHex: string;
  darkHex: string;
  lastLightHex: string;
  lastDarkHex: string;
  selectedHex: string;
}

export const BOARD_THEMES: Record<BoardThemeId, BoardThemeSpec> = {
  chesscom: {
    id: 'chesscom',
    labelVi: 'Chess.com Xanh',
    lightHex: '#EEEED2',
    darkHex: '#769656',
    lastLightHex: '#F5F682',
    lastDarkHex: '#B9CA43',
    selectedHex: '#BACA2B',
  },
  lichess: {
    id: 'lichess',
    labelVi: 'Lichess Gỗ',
    lightHex: '#F0D9B5',
    darkHex: '#B58863',
    lastLightHex: '#CDD26A',
    lastDarkHex: '#AAA23A',
    selectedHex: '#829769',
  },
  ice: {
    id: 'ice',
    labelVi: 'Băng Xanh',
    lightHex: '#DEE3E6',
    darkHex: '#8CA2AD',
    lastLightHex: '#D2E39B',
    lastDarkHex: '#9BB874',
    selectedHex: '#7FA650',
  },
};

export const VALID_PRO_KEYS: Record<string, { label: string; tierName: string }> = {
  'CHESSTUTOR-PRO-2027': {
    label: 'Gói ChessTutor Pro',
    tierName: 'Pro Học Viên',
  },
  'CHESSTUTOR-TUTOR-2027': {
    label: 'Gói ChessTutor Gia Sư',
    tierName: 'Tutor & Lớp Học',
  },
  'DUCKCHESS-VIP-2027': {
    label: 'Tri ân Thành viên DuckChess',
    tierName: 'Pro VIP',
  },
};

export const BOT_SPEED_MS: Record<BotSpeed, { labelVi: string; delayMs: number }> = {
  slow: { labelVi: 'Chậm (Dễ nhìn)', delayMs: 1400 },
  natural: { labelVi: 'Tự nhiên', delayMs: 650 },
  fast: { labelVi: 'Nhanh', delayMs: 180 },
};

export const MOVE_QUALITY_META: Record<
  MoveQuality,
  { symbol: string; labelVi: string; badgeClass: string; colorHex: string }
> = {
  brilliant: {
    symbol: '!!',
    labelVi: 'Thiên tài',
    badgeClass: 'bg-[#26C2A3]/20 text-[#3ce2c1] border-[#26C2A3]/50',
    colorHex: '#26C2A3',
  },
  great: {
    symbol: '!',
    labelVi: 'Tuyệt vời',
    badgeClass: 'bg-[#749BBF]/25 text-[#9bc4e8] border-[#749BBF]/50',
    colorHex: '#749BBF',
  },
  best: {
    symbol: '★',
    labelVi: 'Tốt nhất',
    badgeClass: 'bg-[#81B64C]/25 text-[#a6dc70] border-[#81B64C]/50',
    colorHex: '#81B64C',
  },
  book: {
    symbol: '📖',
    labelVi: 'Sách khai cuộc',
    badgeClass: 'bg-[#D5A47D]/25 text-[#ecc6a6] border-[#D5A47D]/50',
    colorHex: '#D5A47D',
  },
  good: {
    symbol: '✓',
    labelVi: 'Tốt',
    badgeClass: 'bg-[#95B776]/20 text-[#b8d89a] border-[#95B776]/45',
    colorHex: '#95B776',
  },
  inaccuracy: {
    symbol: '?!',
    labelVi: 'Không chính xác',
    badgeClass: 'bg-[#F7C631]/20 text-[#f9d768] border-[#F7C631]/50',
    colorHex: '#F7C631',
  },
  mistake: {
    symbol: '?',
    labelVi: 'Sai lầm',
    badgeClass: 'bg-[#FFA459]/20 text-[#ffb87d] border-[#FFA459]/50',
    colorHex: '#FFA459',
  },
  miss: {
    symbol: '✖',
    labelVi: 'Bỏ lỡ',
    badgeClass: 'bg-[#FF7769]/20 text-[#ff958a] border-[#FF7769]/50',
    colorHex: '#FF7769',
  },
  blunder: {
    symbol: '??',
    labelVi: 'Sai lầm nghiêm trọng',
    badgeClass: 'bg-[#FA412D]/20 text-[#ff7363] border-[#FA412D]/50',
    colorHex: '#FA412D',
  },
};

export const ELO_ANCHOR_OPTIONS: Array<{
  id: EloAnchorId;
  badgeVi: string;
  titleVi: string;
  descVi: string;
  mu0: number;
  rd0: number;
  accentHex: string;
}> = [
  {
    id: 'newcomer',
    badgeVi: '200 – 500 Elo',
    titleVi: 'Mới biết cách đi quân',
    descVi: 'Biết luật đi các quân cơ bản nhưng chưa quen phòng thủ hoặc hay bị chiếu bất ngờ.',
    mu0: 320,
    rd0: 235,
    accentHex: '#81B64C',
  },
  {
    id: 'casual',
    badgeVi: '500 – 850 Elo',
    titleVi: 'Biết chơi cơ bản & giải trí',
    descVi: 'Đã chơi vài ván với bạn bè hoặc máy, hiểu nhập thành nhưng đôi khi còn để sót quân.',
    mu0: 650,
    rd0: 255,
    accentHex: '#56B4E9',
  },
  {
    id: 'intermediate',
    badgeVi: '850 – 1250 Elo',
    titleVi: 'Chơi thường xuyên & biết chiến thuật',
    descVi: 'Nhận ra được các đòn chĩa đôi, ghim quân, chiếu mở và muốn đo chính xác sức tính.',
    mu0: 1000,
    rd0: 255,
    accentHex: '#E58F2A',
  },
  {
    id: 'club',
    badgeVi: '1250 – 1750 Elo',
    titleVi: 'Kỳ thủ kinh nghiệm / Câu lạc bộ',
    descVi: 'Nắm vững khai cuộc, biết tính biến 2–3 nước và kỹ thuật chuyển tàn cuộc thực chiến.',
    mu0: 1350,
    rd0: 250,
    accentHex: '#A78BFA',
  },
];

export const ELO_PILLAR_META: Record<
  EloPillar,
  {
    labelVi: string;
    shortVi: string;
    colorHex: string;
    strengthTextVi: string;
    blindSpotTextVi: string;
    remedialStageId: string;
  }
> = {
  rulesSafety: {
    labelVi: 'Luật Cờ & An Toàn Vua',
    shortVi: 'An toàn Vua',
    colorHex: '#81B64C',
    strengthTextVi: 'Phản xạ bảo vệ Vua, thoát chiếu và nhận diện quân không ai bảo vệ rất tỉnh táo.',
    blindSpotTextVi: 'Cần rèn thêm thói quen kiểm tra an toàn Vua, hàng ngang cuối và quân bị bỏ hở trước khi đi.',
    remedialStageId: 'stage-1',
  },
  tactics: {
    labelVi: 'Đòn Chiến Thuật & Tính Toán',
    shortVi: 'Chiến thuật',
    colorHex: '#FA412D',
    strengthTextVi: 'Nhạy bén với các đòn chĩa đôi, ghim, xiên và tổ hợp phối hợp bắt hơn quân.',
    blindSpotTextVi: 'Đôi khi bỏ lỡ đòn phối hợp 2 nước (chĩa đôi, đánh lạc hướng, chiếu mở) để trừng phạt đối thủ.',
    remedialStageId: 'stage-2',
  },
  opening: {
    labelVi: 'Khai Cuộc & Trung Tâm',
    shortVi: 'Khai cuộc',
    colorHex: '#56B4E9',
    strengthTextVi: 'Triển khai quân khai cuộc đúng nguyên tắc, giành trung tâm và chống bẫy sớm tốt.',
    blindSpotTextVi: 'Khai cuộc còn mất nhịp hoặc chưa tận dụng tốt nguyên tắc giành trung tâm và mở quân nhanh.',
    remedialStageId: 'stage-4',
  },
  strategy: {
    labelVi: 'Chiến Lược & Thế Trận',
    shortVi: 'Chiến lược',
    colorHex: '#A78BFA',
    strengthTextVi: 'Biết đặt quân vào cột mở, tiền đồn mạnh và đánh giá cấu trúc Tốt trung cuộc sắc sảo.',
    blindSpotTextVi: 'Khi bàn cờ không có đòn ăn quân ngay, bạn cần thêm kế hoạch chiếm cột mở và cải thiện quân xấu.',
    remedialStageId: 'stage-6',
  },
  endgame: {
    labelVi: 'Sát Cục & Tàn Cuộc',
    shortVi: 'Tàn cuộc',
    colorHex: '#F5C563',
    strengthTextVi: 'Kỹ thuật chiếu hết dứt điểm và xử lý Vua – Tốt – Xe trong tàn cuộc rất chuẩn xác.',
    blindSpotTextVi: 'Cần củng cố các mẫu chiếu hết chuẩn và kỹ thuật Đối Vua / hộ tống Tốt thông ở tàn cuộc.',
    remedialStageId: 'stage-7',
  },
};

export function getTierByElo(elo: number): { tier: EloTier; labelVi: string } {
  if (elo < 480) return { tier: 'beginner', labelVi: 'Tân binh Nhập môn' };
  if (elo < 800) return { tier: 'novice', labelVi: 'Cơ bản Vững chắc' };
  if (elo < 1150) return { tier: 'intermediate', labelVi: 'Chiến thuật Trung cấp' };
  if (elo < 1450) return { tier: 'club', labelVi: 'Kỳ thủ Câu lạc bộ' };
  return { tier: 'advanced', labelVi: 'Tiền Kiện tướng Học viện' };
}

export function getStageRecommendationByElo(elo: number): {
  recommendedStageId: string;
  unlockedStageIds: string[];
} {
  if (elo < 450) {
    return {
      recommendedStageId: 'stage-0',
      unlockedStageIds: ['stage-0'],
    };
  }
  if (elo < 700) {
    return {
      recommendedStageId: 'stage-1',
      unlockedStageIds: ['stage-0', 'stage-1'],
    };
  }
  if (elo < 950) {
    return {
      recommendedStageId: 'stage-2',
      unlockedStageIds: ['stage-0', 'stage-1', 'stage-2'],
    };
  }
  if (elo < 1150) {
    return {
      recommendedStageId: 'stage-3',
      unlockedStageIds: ['stage-0', 'stage-1', 'stage-2', 'stage-3'],
    };
  }
  if (elo < 1350) {
    return {
      recommendedStageId: 'stage-4',
      unlockedStageIds: ['stage-0', 'stage-1', 'stage-2', 'stage-3', 'stage-4'],
    };
  }
  if (elo < 1500) {
    return {
      recommendedStageId: 'stage-5',
      unlockedStageIds: ['stage-0', 'stage-1', 'stage-2', 'stage-3', 'stage-4', 'stage-5'],
    };
  }
  if (elo < 1650) {
    return {
      recommendedStageId: 'stage-6',
      unlockedStageIds: ['stage-0', 'stage-1', 'stage-2', 'stage-3', 'stage-4', 'stage-5', 'stage-6'],
    };
  }
  return {
    recommendedStageId: 'stage-7',
    unlockedStageIds: [
      'stage-0',
      'stage-1',
      'stage-2',
      'stage-3',
      'stage-4',
      'stage-5',
      'stage-6',
      'stage-7',
    ],
  };
}

function cleanHandleToken(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/\([^)]*\)/g, '')
    .replace(/^@+/, '')
    .trim()
    .toLowerCase();
}

/**
 * Matches which side ('w' or 'b') belongs to the user given candidate handles/names
 * (e.g. saved Chess.com/Lichess handle `vitcon111` or DuckChess profile `vitcon`).
 * Priority: exact handle match in order -> prefix handle match (>= 4 alphanumeric chars).
 */
export function matchKnownPlayerSide(
  whiteName?: string | null,
  blackName?: string | null,
  candidates?: Array<string | null | undefined>,
): 'w' | 'b' | null {
  const w = cleanHandleToken(whiteName);
  const b = cleanHandleToken(blackName);
  if ((!w && !b) || !candidates || candidates.length === 0) return null;

  const cleanedCandidates = candidates
    .map((c) => cleanHandleToken(c))
    .filter((c) => c.length >= 2 && c !== 'khách' && c !== 'guest' && c !== 'bạn');

  // 1. Exact case-insensitive handle match
  for (const cand of cleanedCandidates) {
    if (b && b === cand && w !== cand) return 'b';
    if (w && w === cand && b !== cand) return 'w';
  }

  // 2. Prefix / base-handle match for >= 4 alphanumeric chars (e.g. "vitcon" -> "vitcon111")
  for (const cand of cleanedCandidates) {
    const alnum = cand.replace(/[^a-z0-9_-]/g, '');
    if (alnum.length < 4) continue;
    const matchW = Boolean(w && (w.startsWith(alnum) || alnum.startsWith(w)));
    const matchB = Boolean(b && (b.startsWith(alnum) || alnum.startsWith(b)));
    if (matchB && !matchW) return 'b';
    if (matchW && !matchB) return 'w';
  }

  return null;
}

/**
 * Renders a move's Vietnamese Coach commentary dynamically for whichever side (`playerSide`)
 * is currently designated as `"Bạn"`, addressing the opponent by name instead of `"Bạn"`.
 */
export function resolvePerspectiveCoachSpeech(
  move: Pick<AnalyzedMove, 'side' | 'coachSpeechVi' | 'coachSpeechActorVi'>,
  playerSide: 'w' | 'b',
  whiteName?: string | null,
  blackName?: string | null,
): string {
  const isUserMove = move.side === playerSide;
  const rawSideLabel =
    move.side === 'w'
      ? whiteName?.replace(/\s*\(\d+\)\s*$/, '').trim() || 'Quân Trắng'
      : blackName?.replace(/\s*\(\d+\)\s*$/, '').trim() || 'Quân Đen';
  const actorCap = isUserMove ? 'Bạn' : rawSideLabel;
  const actorLower = isUserMove ? 'bạn' : rawSideLabel;

  if (move.coachSpeechActorVi) {
    return move.coachSpeechActorVi
      .replace(/\{ACTOR\}/g, actorCap)
      .replace(/\{actor\}/g, actorLower);
  }

  if (isUserMove) {
    return move.coachSpeechVi;
  }

  return move.coachSpeechVi
    .replace(/\bBạn\b/g, actorCap)
    .replace(/\bbạn\b/g, actorLower);
}
