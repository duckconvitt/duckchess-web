import type {
  AnalyzedMove,
  BoardThemeId,
  BotPersonalityId,
  BotPersonalitySpec,
  BotSpeed,
  EloAnchorId,
  EloPillar,
  EloTier,
  GmLegendId,
  GmLegendPreset,
  MoveQuality,
  PieceThemeId,
  SparringTimeControlId,
  SparringTimeControlSpec,
} from './types';

export const CONSENT_VERSION_VN = '2026.1-VN';

export const MAHIRU_FEEDBACK_FORM_VIEW_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLScJmUcRPIA-nzh5b1WTjzPI3J4GfZ1dPjkDEqDuYYtm3Eh8lA/viewform';
export const MAHIRU_FEEDBACK_FORM_SHORT_URL = 'https://forms.gle/rA64n9oAwbCdECro8';
export const MAHIRU_FEEDBACK_USER_ENTRY_KEY = 'entry.288007989';

export function buildMahiruFeedbackFormUrl(
  user?: {
    username?: string;
    publicCode?: string;
    displayName?: string;
  } | null,
): string {
  const identityParts = [
    user?.username ? `@${user.username.trim()}` : user?.displayName?.trim(),
    user?.publicCode?.trim(),
  ].filter((part): part is string => Boolean(part && part.length > 0));

  if (identityParts.length === 0) {
    return MAHIRU_FEEDBACK_FORM_VIEW_URL;
  }

  const params = new URLSearchParams({
    usp: 'pp_url',
    [MAHIRU_FEEDBACK_USER_ENTRY_KEY]: identityParts.join(' · '),
  });
  return `${MAHIRU_FEEDBACK_FORM_VIEW_URL}?${params.toString()}`;
}

export const STORAGE_KEYS = {
  CURRENT_USER_ID: 'chesstutor_current_user_id_v1',
  USERS_MAP: 'chesstutor_users_map_v1',
  BOARD_THEME: 'chesstutor_board_theme_v1',
  LAST_CHESS_USERNAME: 'chesstutor_last_chess_username_v1',
  SESSION_TOKEN: 'duckchess_session_token_v1',
  LOCAL_MATCHES_FALLBACK: 'duckchess_local_matches_v1',
  INTERNAL_VOICE_CODE: 'duckchess_internal_voice_code_v1',
  INTERNAL_VOICE_GRANTS: 'duckchess_internal_voice_grants_v2',
  BOARD_SFX_MUTED: 'duckchess_board_sfx_muted_v1',
  PIECE_THEME: 'duckchess_piece_theme_v1',
  OWNED_PIECE_THEMES_HINT: 'duckchess_owned_piece_themes_v1',
} as const;

export interface BoardThemeSpec {
  id: BoardThemeId;
  labelVi: string;
  shortVi: string;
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
    shortVi: 'Xanh',
    lightHex: '#EEEED2',
    darkHex: '#769656',
    lastLightHex: '#F5F682',
    lastDarkHex: '#B9CA43',
    selectedHex: '#BACA2B',
  },
  lichess: {
    id: 'lichess',
    labelVi: 'Lichess Gỗ',
    shortVi: 'Gỗ',
    lightHex: '#F0D9B5',
    darkHex: '#B58863',
    lastLightHex: '#CDD26A',
    lastDarkHex: '#AAA23A',
    selectedHex: '#829769',
  },
  ice: {
    id: 'ice',
    labelVi: 'Băng Xanh',
    shortVi: 'Băng',
    lightHex: '#DEE3E6',
    darkHex: '#8CA2AD',
    lastLightHex: '#D2E39B',
    lastDarkHex: '#9BB874',
    selectedHex: '#7FA650',
  },
  walnut: {
    id: 'walnut',
    labelVi: 'Gỗ Óc Chó Cổ Điển',
    shortVi: 'Óc Chó',
    lightHex: '#EAD6B8',
    darkHex: '#8B5A2B',
    lastLightHex: '#E5D36B',
    lastDarkHex: '#B28F2E',
    selectedHex: '#C2A633',
  },
  ocean: {
    id: 'ocean',
    labelVi: 'Đại Dương Giải Đấu',
    shortVi: 'Biển',
    lightHex: '#E4EFF7',
    darkHex: '#4B7399',
    lastLightHex: '#CBE896',
    lastDarkHex: '#6F9F63',
    selectedHex: '#5FA8D3',
  },
  contrast: {
    id: 'contrast',
    labelVi: 'Tương Phản Cao (Dễ Nhìn)',
    shortVi: 'Rõ Nét',
    lightHex: '#FAF7F0',
    darkHex: '#525B66',
    lastLightHex: '#F7EA7E',
    lastDarkHex: '#969F3E',
    selectedHex: '#81B64C',
  },
};

export interface PieceThemeSpec {
  id: PieceThemeId;
  labelVi: string;
  shortVi: string;
  previewBgHex: string;
  shopPriceGems?: number;
  badgeSrc?: string;
  subtitleVi?: string;
  showcaseLightHex?: string;
  showcaseDarkHex?: string;
  autoBoardTheme?: BoardThemeId;
}

export const PIECE_THEMES: Record<PieceThemeId, PieceThemeSpec> = {
  neo: {
    id: 'neo',
    labelVi: 'Neo Hiện Đại',
    shortVi: 'Neo',
    previewBgHex: '#769656',
  },
  classic: {
    id: 'classic',
    labelVi: 'Cổ Điển Giải Đấu',
    shortVi: 'Cổ Điển',
    previewBgHex: '#5C6470',
  },
  wood: {
    id: 'wood',
    labelVi: 'Gỗ Chạm Hoàng Gia',
    shortVi: 'Gỗ',
    previewBgHex: '#8B5A2B',
  },
  merida: {
    id: 'merida',
    labelVi: 'Merida Sách Cờ',
    shortVi: 'Merida',
    previewBgHex: '#6A7B53',
  },
  crystal: {
    id: 'crystal',
    labelVi: 'Băng Tinh Pha Lê',
    shortVi: 'Băng',
    previewBgHex: '#4B7399',
  },
  minimal: {
    id: 'minimal',
    labelVi: 'Tối Giản Rõ Nét',
    shortVi: 'Rõ Nét',
    previewBgHex: '#47505B',
  },
  sweet: {
    id: 'sweet',
    labelVi: 'Bánh Ngọt',
    shortVi: 'Bánh Ngọt',
    previewBgHex: '#8C3860',
    shopPriceGems: 10,
    badgeSrc: '/pieces/sweet/logo.png',
    subtitleVi: 'Tiệc trà kem dâu & binh đoàn cacao',
    showcaseLightHex: '#F0D9B5',
    showcaseDarkHex: '#B58863',
    autoBoardTheme: 'lichess',
  },
  wizard: {
    id: 'wizard',
    labelVi: 'Phù Thuỷ',
    shortVi: 'Phù Thuỷ',
    previewBgHex: '#7E2632',
    shopPriceGems: 10,
    badgeSrc: '/pieces/wizard/logo.png',
    subtitleVi: 'Học viện phép thuật & hắc ám',
    showcaseLightHex: '#DEE3E6',
    showcaseDarkHex: '#8CA2AD',
    autoBoardTheme: 'ice',
  },
};

export const BOT_SPEED_MS: Record<BotSpeed, { labelVi: string; delayMs: number }> = {
  slow: { labelVi: 'Chậm (Dễ nhìn)', delayMs: 1400 },
  natural: { labelVi: 'Tự nhiên', delayMs: 650 },
  fast: { labelVi: 'Nhanh', delayMs: 180 },
};

export const BOT_PERSONALITIES: Record<BotPersonalityId, BotPersonalitySpec> = {
  coach: {
    id: 'coach',
    nameVi: 'Gia Sư Điềm Đạm',
    taglineVi: 'Chơi chuẩn mực, cân bằng công thủ, thích hợp rèn tư duy nền tảng.',
    badgeVi: 'Cân bằng',
    iconSrc: '/assets/icons/personalities/normal.png',
    accentHex: '#81B64C',
    textAccentHex: '#4D8F24',
    selectionNoticeVi:
      'Bạn đã chọn gia sư {{#4D8F24|điềm đạm cân bằng}} — lối đánh chuẩn mực, hài hòa giữa công và thủ giúp bạn rèn tư duy nền tảng vững chắc.',
    greetingVi: 'Chúng ta đánh một ván chuẩn mực nhé! Hãy kiểm soát trung tâm và nhập thành sớm.',
    checkBanterVi: 'Chiếu Vua! Hãy quan sát thật kỹ các ô thoát an toàn nhé.',
    captureBanterVi: 'Tôi xin phép trao đổi quân ở nhịp này để đơn giản hóa thế cờ.',
    endgameBanterVi: 'Bước vào tàn cuộc rồi, hãy kích hoạt Vua tiến ra trung tâm nào!',
  },
  aggressive: {
    id: 'aggressive',
    nameVi: 'Chiến Thần Tấn Công',
    taglineVi: 'Ưa thích lao lên dồn ép cánh Vua, tung đòn chiếu và mở cột tấn công trực diện.',
    badgeVi: 'Tấn công',
    iconSrc: '/assets/icons/personalities/sword-wound.png',
    accentHex: '#EF4444',
    textAccentHex: '#DC2626',
    selectionNoticeVi:
      'Bạn đã chọn gia sư {{#DC2626|tấn công mạnh}} — luôn chủ động dâng cao đội hình, mở cột và dồn ép trực diện vào thành Vua của bạn!',
    greetingVi: 'Hãy giữ chặt thành Vua của bạn! Tôi sẽ dâng toàn lực tấn công ngay từ khai cuộc đấy!',
    checkBanterVi: 'Chiếu Vua! Tuyến phòng thủ của bạn đang rung chuyển rồi!',
    captureBanterVi: 'Phá vỡ lá chắn! Từng quân cờ cản đường đều sẽ bị cuốn phăng!',
    endgameBanterVi: 'Dù còn ít quân, mũi nhọn tấn công của tôi vẫn không hề giảm nhiệt!',
  },
  solid: {
    id: 'solid',
    nameVi: 'Pháo Đài Thép',
    taglineVi: 'Ưu tiên cấu trúc Tốt bền vững, an toàn Vua tuyệt đối và đổi quân đưa về tàn cuộc.',
    badgeVi: 'Phòng thủ',
    iconSrc: '/assets/icons/personalities/checked-shield.png',
    accentHex: '#3B82F6',
    textAccentHex: '#1D6FE8',
    selectionNoticeVi:
      'Bạn đã chọn gia sư {{#1D6FE8|phòng thủ chắc chắn}} — ưu tiên xây pháo đài Tốt kiên cố, hóa giải mọi đòn đánh và đưa ván cờ về tàn cuộc.',
    greetingVi: 'Muốn xuyên thủng phòng tuyến của tôi không dễ đâu. Hãy xem ai kiên nhẫn hơn nhé!',
    checkBanterVi: 'Một đòn chiếu gọn gàng sau khi thế trận đã được củng cố vững chắc.',
    captureBanterVi: 'Đổi quân chuẩn xác giúp cấu trúc bàn cờ của tôi càng thêm kiên cố.',
    endgameBanterVi: 'Tàn cuộc chính là sân nhà của lối đánh chắc chắn và kỷ luật!',
  },
  tricky: {
    id: 'tricky',
    nameVi: 'Bậc Thầy Cạm Bẫy',
    taglineVi: 'Chuyên rình rập đòn chĩa đôi, ghim quân và gài những biến chiến thuật bất ngờ.',
    badgeVi: 'Cạm bẫy',
    iconSrc: '/assets/icons/personalities/wolf-trap.png',
    accentHex: '#A855F7',
    textAccentHex: '#8B2CF5',
    selectionNoticeVi:
      'Bạn đã chọn gia sư {{#8B2CF5|cạm bẫy hiểm hóc}} — chuyên rình rập đòn chĩa đôi, thí quân bất ngờ và giăng bẫy chiến thuật khắp bàn cờ!',
    greetingVi: 'Cẩn thận từng bước chân nhé! Trên bàn cờ này chỗ nào cũng có thể ẩn chứa cạm bẫy đấy.',
    checkBanterVi: 'Bất ngờ chưa? Đòn chiếu này đã nằm trong tính toán từ hai nhịp trước!',
    captureBanterVi: 'Ồ, cảm ơn món quà chiến thuật này nhé!',
    endgameBanterVi: 'Cờ tàn vẫn đầy rẫy bẫy chĩa đôi và phong cấp bất ngờ, đừng lơ là!',
  },
};

export const GM_BOT_PRESETS: Record<GmLegendId, GmLegendPreset> = {
  magnus: {
    id: 'magnus',
    nameVi: 'Magnus Carlsen',
    shortNameVi: 'Magnus Carlsen',
    titleVi: 'Vua Cờ Tàn Cuộc & Ép Vị Trí',
    avatarSrc: '/assets/gms/magnus.webp',
    elo: 2850,
    basePersonality: 'coach',
    accentHex: '#F5C563',
    styleSummaryVi: 'Độ chính xác máy tính, khai thác từng ưu thế nhỏ và siết tàn cuộc lạnh lùng.',
    selectionNoticeVi:
      'Bạn đang khiêu chiến {{#D97706|Đại Kiện Tướng Magnus Carlsen (2850 Elo)}} — bậc thầy chuyển hóa ưu thế nhỏ và tàn cuộc chuẩn xác tới từng ô cờ!',
    preferredWhiteOpeningsUci: [
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'],
      ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'g2g3'],
      ['c2c4', 'e7e5', 'b1c3', 'g8f6', 'g1f3'],
    ],
    preferredBlackRepliesByFirstMove: {
      e2e4: ['c7c5', 'e7e5'],
      d2d4: ['g8f6', 'd7d5'],
      c2c4: ['e7e5', 'g8f6'],
      g1f3: ['g8f6', 'd7d5'],
    },
  },
  hikaru: {
    id: 'hikaru',
    nameVi: 'Hikaru Nakamura',
    shortNameVi: 'Hikaru Nakamura',
    titleVi: 'Vua Cờ Chớp & Phản Công Thực Chiến',
    avatarSrc: '/assets/gms/hikaru.webp',
    elo: 2800,
    basePersonality: 'tricky',
    accentHex: '#A855F7',
    styleSummaryVi: 'Tính toán biến phức tạp cực nhanh, phòng thủ lì lợm và phản đòn sắc lẹm.',
    selectionNoticeVi:
      'Bạn đang khiêu chiến {{#8B2CF5|Đại Kiện Tướng Hikaru Nakamura (2800 Elo)}} — lối đánh tốc độ biến ảo, luôn tạo thế cờ rối rắm để phản công chí mạng!',
    preferredWhiteOpeningsUci: [
      ['g1f3', 'd7d5', 'g2g3'],
      ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4'],
      ['b2b3', 'e7e5', 'c1b2'],
    ],
    preferredBlackRepliesByFirstMove: {
      e2e4: ['c7c5', 'g7g6'],
      d2d4: ['g8f6', 'g7g6'],
      c2c4: ['g8f6', 'e7e5'],
      g1f3: ['g7g6', 'c7c5'],
    },
  },
  tal: {
    id: 'tal',
    nameVi: 'Mikhail Tal',
    shortNameVi: 'Mikhail Tal',
    titleVi: 'Phù Thủy Riga — Bão Thí Quân',
    avatarSrc: '/assets/gms/tal.webp',
    elo: 2700,
    basePersonality: 'aggressive',
    accentHex: '#EF4444',
    styleSummaryVi: 'Sẵn sàng thí quân mở toang cột dọc, dồn toàn lực công phá thành Vua đối thủ.',
    selectionNoticeVi:
      'Bạn đang khiêu chiến {{#DC2626|Đại Kiện Tướng Mikhail Tal (2700 Elo)}} — phù thủy thí quân táo bạo, luôn kéo bạn vào khu rừng chiến thuật rực lửa!',
    preferredWhiteOpeningsUci: [
      ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4'],
      ['e2e4', 'e7e5', 'f2f4'],
    ],
    preferredBlackRepliesByFirstMove: {
      e2e4: ['c7c5'],
      d2d4: ['g8f6', 'c7c5'],
      c2c4: ['c7c5', 'g8f6'],
      g1f3: ['c7c5'],
    },
  },
  karpov: {
    id: 'karpov',
    nameVi: 'Anatoly Karpov',
    shortNameVi: 'Anatoly Karpov',
    titleVi: 'Bậc Thầy Siết Chặt Không Gian',
    avatarSrc: '/assets/gms/karpov.webp',
    elo: 2750,
    basePersonality: 'solid',
    accentHex: '#3B82F6',
    styleSummaryVi: 'Triệt tiêu mọi ý đồ phản công của đối phương từ trong trứng nước bằng thế trận thép.',
    selectionNoticeVi:
      'Bạn đang khiêu chiến {{#1D6FE8|Đại Kiện Tướng Anatoly Karpov (2750 Elo)}} — pháo đài kiểm soát không gian nghẹt thở, bóp nghẹt mọi cơ hội phản kích!',
    preferredWhiteOpeningsUci: [
      ['d2d4', 'g8f6', 'c2c4', 'e7e6', 'b1c3'],
      ['e2e4', 'c7c6', 'd2d4', 'd7d5'],
    ],
    preferredBlackRepliesByFirstMove: {
      e2e4: ['c7c6', 'e7e5'],
      d2d4: ['e7e6', 'g8f6'],
      c2c4: ['e7e6'],
      g1f3: ['e7e6', 'd7d5'],
    },
  },
};

export const SPARRING_TIME_CONTROLS: Record<SparringTimeControlId, SparringTimeControlSpec> = {
  unlimited: {
    id: 'unlimited',
    labelVi: 'Không giới hạn (Tập luyện)',
    shortVi: '∞ Tập luyện',
    initialTimeSec: 0,
    incrementSec: 0,
    pgnHeader: '-',
  },
  bullet_1_0: {
    id: 'bullet_1_0',
    labelVi: 'Siêu chớp 1p + 0s',
    shortVi: '1p + 0s',
    initialTimeSec: 60,
    incrementSec: 0,
    pgnHeader: '60+0',
  },
  blitz_3_2: {
    id: 'blitz_3_2',
    labelVi: 'Cờ chớp 3p + 2s',
    shortVi: '3p + 2s',
    initialTimeSec: 180,
    incrementSec: 2,
    pgnHeader: '180+2',
  },
  blitz_5_0: {
    id: 'blitz_5_0',
    labelVi: 'Cờ chớp 5p + 0s',
    shortVi: '5p + 0s',
    initialTimeSec: 300,
    incrementSec: 0,
    pgnHeader: '300+0',
  },
  rapid_10_0: {
    id: 'rapid_10_0',
    labelVi: 'Cờ nhanh 10p + 0s',
    shortVi: '10p + 0s',
    initialTimeSec: 600,
    incrementSec: 0,
    pgnHeader: '600+0',
  },
};

export const BOSS_TIME_CONTROL = {
  initialTimeSec: 300, // 5 minutes
  incrementSec: 1,     // +1 second Fischer increment per move
  initialTimeMs: 300_000,
  incrementMs: 1_000,
  shortLabelVi: '5p + 1s',
  pgnHeader: '300+1',
} as const;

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
  tricky: {
    symbol: '!?',
    labelVi: 'Hiểm hóc',
    badgeClass: 'bg-[#913AFF]/22 text-[#d4a8ff] border-[#913AFF]/55',
    colorHex: '#913AFF',
  },
  best: {
    symbol: '★',
    labelVi: 'Tốt nhất',
    badgeClass: 'bg-[#81B64C]/25 text-[#a6dc70] border-[#81B64C]/50',
    colorHex: '#81B64C',
  },
  excellent: {
    symbol: '👍',
    labelVi: 'Xuất sắc',
    badgeClass: 'bg-[#96BC4B]/22 text-[#b8df6e] border-[#96BC4B]/50',
    colorHex: '#96BC4B',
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
