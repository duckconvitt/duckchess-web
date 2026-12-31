import { Chess, type Move } from 'chess.js';
import { matchKnownPlayerSide } from '@/shared/constants';
import type {
  AnalyzedMove,
  ChessComGameSummary,
  ChessImportHints,
  ChessImportResult,
  GameReviewReport,
  MoveQuality,
  MoveQualityCounts,
} from '@/shared/types';
import {
  applyUciMove,
  getMaterialBalanceCp,
  moveToUci,
  PIECE_VALUE_CP,
} from '../chess/boardUtils';
import {
  analyzeSingleMoveWithCoach,
  buildCoachMoveNarrative,
  type CoachMoveAnalysis,
} from '../coach/coachCommentary';
import { extractMoveVisualAnnotations } from '../coach/boardAnnotations';
import {
  evaluatePositionBalancedCp,
  isBookMove,
} from '../engine/localEngine';
import {
  classifyChessComMoveV2,
  computeGameAccuracy,
  computeMoveAccuracy,
  detectGenuineSacrifice,
  estimateGamePerformanceElo,
  extractTrickySignals,
  seeGain,
  winPctFromCp,
} from '../engine/seeAndWinProb';
import { evaluatePositionsWithStockfish } from '../engine/stockfishAdapter';

export interface SamplePgnGame {
  id: string;
  titleVi: string;
  subtitleVi: string;
  pgn: string;
}

export interface AnalyzeFullGameOptions {
  perspectiveSide?: 'w' | 'b';
  onProgress?: (done: number, total: number) => void;
}

export type ExternalChessPlatform = 'chesscom' | 'lichess';

export interface UserHistoryGameItem extends ChessComGameSummary {
  id: string;
  outcomeForUser: 'win' | 'loss' | 'draw';
  scoreDisplay: string;
  movesCount: number;
}

export interface UserHistoryPageSession {
  platform: ExternalChessPlatform;
  username: string;
  items: UserHistoryGameItem[];
  hasMore: boolean;
  chessComArchives?: string[];
  nextArchiveIdx?: number;
  bufferedItems?: UserHistoryGameItem[];
  lichessUntilMs?: number;
}

const MAX_ANALYSIS_PLIES = 200;

export const SAMPLE_PGN_GAMES: SamplePgnGame[] = [
  {
    id: 'sample-scholars-trap',
    titleVi: 'Bẫy Chiếu Hết 4 Nước (Ô f7)',
    subtitleVi: 'Tình huống kinh điển người mới hay thua sớm',
    pgn: `[Event "ChessTutor Sample - Bẫy f7"]
[White "MinhAnh (650)"]
[Black "HungNguyen (620)"]
[Result "1-0"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`,
  },
  {
    id: 'sample-knight-fork',
    titleVi: 'Đòn Đôi Mã Chĩa Vua & Xe',
    subtitleVi: 'Sai lầm phòng thủ c7 khiến Đen mất Xe',
    pgn: `[Event "ChessTutor Sample - Đòn Đôi"]
[White "KhaiCuocChuan (980)"]
[Black "NguoiMoi (890)"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. Nc3 d6 5. Ng5 h6 6. Nxf7 1-0`,
  },
  {
    id: 'sample-hanging-queen',
    titleVi: 'Mất Hậu Vì Quên Quan Sát Đường Chéo',
    subtitleVi: 'Bài học quét quân treo trước khi đi',
    pgn: `[Event "ChessTutor Sample - Quân Treo"]
[White "HocVienA (780)"]
[Black "HocVienB (810)"]
[Result "0-1"]

1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. Qd3 dxc4 6. Qxc4 Nc6 7. e3 O-O 8. Bd3 Nb4 9. Qb3 Nxd3+ 0-1`,
  },
  {
    id: 'sample-brilliant-queen-sac',
    titleVi: 'Đòn Thí Hậu Thiên Tài (!!)',
    subtitleVi: 'Thí Hậu táo bạo để dùng Mã và Tượng chiếu hết',
    pgn: `[Event "ChessTutor Sample - Nước Đi Thiên Tài"]
[White "KyThuTre (1350)"]
[Black "DoiThuCLB (1340)"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0`,
  },
  {
    id: 'sample-englund-tricky',
    titleVi: 'Bẫy Gambit Englund & Nước Hiểm Hóc (!?)',
    subtitleVi: 'Đen gài bẫy 5...Qxb2!? buộc Trắng sập bẫy mất Hậu & chiếu hết',
    pgn: `[Event "Chess.com Tricky (!?) Showcase - Englund Gambit"]
[White "HocVienTrang (1150)"]
[Black "CaoThuGaiBay (1180)"]
[WhiteElo "1150"]
[BlackElo "1180"]
[Result "0-1"]

1. d4 e5 2. dxe5 Nc6 3. Nf3 Qe7 4. Bf4 Qb4+ 5. Bd2 Qxb2 6. Bc3 Bb4 7. Qd2 Bxc3 8. Qxc3 Qc1# 0-1`,
  },
  {
    id: 'sample-morphy-opera',
    titleVi: 'Ván Cờ Nhà Hát Opera — Paul Morphy (!!)',
    subtitleVi: 'Kiệt tác 3 nước Thiên tài (10.Nxb5!!, 13.Rxd7!!, 16.Qb8+!!)',
    pgn: `[Event "Paris Opera Game 1858"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
];

const CHESSCOM_GAME_LINK_RE =
  /(?:https?:\/\/)?(?:www\.)?chess\.com\/(?:(?:analysis\/)?game\/(?:(live|daily)\/)?|(live|daily)\/game\/|live#g=)(\d+)/i;
const CHESSCOM_MEMBER_URL_RE =
  /(?:https?:\/\/)?(?:www\.)?chess\.com\/(?:member|players)\/([a-zA-Z0-9_-]{3,25})/i;
const LICHESS_USER_URL_RE =
  /(?:https?:\/\/)?(?:[a-z]+\.)?lichess\.org\/@\/([a-zA-Z0-9_-]{2,30})/i;
const LICHESS_GAME_URL_RE =
  /(?:https?:\/\/)?(?:[a-z]+\.)?lichess\.org\/(?:game\/export\/|embed\/game\/)?(?!(?:@|training|tournament|study|broadcast|tv|player|team)\b)([a-zA-Z0-9]{8})(?:[a-zA-Z0-9]{4})?(?:\/(white|black))?(?:[?#].*)?$/i;
const RAW_PGN_RE =
  /\[(?:Event|Site|White|Black|FEN)\s+"[^"]*"\]|(?:^|\s)1\.\s*(?:[a-h][1-8x]|[NBRQK][a-h1-8x]|O-O)/m;
const BARE_USERNAME_RE = /^[a-zA-Z0-9_-]{2,25}$/;

export function countPgnFullMovesFast(pgn: string): number {
  if (!pgn) return 0;
  const body = pgn.replace(/^\[[^\]]*\]\s*/gm, ' ').replace(/\{[^}]*\}/g, ' ');
  let maxMove = 0;
  const re = /(?:^|\s)(\d+)\.\s*(?!\.\.)[A-Za-z0-9O]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    const n = Number(m[1]);
    if (n > maxMove) maxMove = n;
  }
  return maxMove;
}

function classifyChessComOutcome(
  whiteResult: string | undefined,
  blackResult: string | undefined,
  perspectiveSide: 'w' | 'b',
  pgn: string,
): { outcomeForUser: 'win' | 'loss' | 'draw'; scoreDisplay: string } {
  const resTag = /\[Result\s+"([^"]+)"\]/i.exec(pgn)?.[1]?.trim() ?? '';
  if (resTag === '1-0' || whiteResult === 'win') {
    return {
      scoreDisplay: '1-0',
      outcomeForUser: perspectiveSide === 'w' ? 'win' : 'loss',
    };
  }
  if (resTag === '0-1' || blackResult === 'win') {
    return {
      scoreDisplay: '0-1',
      outcomeForUser: perspectiveSide === 'b' ? 'win' : 'loss',
    };
  }
  return { scoreDisplay: '½-½', outcomeForUser: 'draw' };
}

async function pullChessComArchiveBatch(params: {
  username: string;
  archives: string[];
  startArchiveIdx: number;
  existingBuffer: UserHistoryGameItem[];
  pageSize: number;
}): Promise<{
  pageItems: UserHistoryGameItem[];
  remainingBuffer: UserHistoryGameItem[];
  nextArchiveIdx: number;
  hasMore: boolean;
}> {
  const buffer = [...params.existingBuffer];
  let idx = params.startArchiveIdx;
  const clean = params.username.toLowerCase();

  while (buffer.length < params.pageSize && idx < params.archives.length) {
    const archiveUrl = params.archives[idx];
    idx += 1;
    const res = await fetch(archiveUrl, { headers: { Accept: 'application/json' } });
    if (!res.ok) continue;
    const json = (await res.json()) as {
      games?: Array<{
        uuid?: string;
        url?: string;
        pgn?: string;
        time_class?: string;
        end_time?: number;
        white?: { username?: string; rating?: number; result?: string };
        black?: { username?: string; rating?: number; result?: string };
      }>;
    };

    const monthGames = (json.games ?? []).filter((g) => Boolean(g.pgn)).reverse();
    for (const g of monthGames) {
      const pgn = g.pgn ?? '';
      const whiteUsername = g.white?.username ?? 'White';
      const blackUsername = g.black?.username ?? 'Black';
      const perspectiveSide: 'w' | 'b' =
        blackUsername.toLowerCase() === clean
          ? 'b'
          : whiteUsername.toLowerCase() === clean
            ? 'w'
            : (matchKnownPlayerSide(whiteUsername, blackUsername, [clean]) ?? 'w');
      const { outcomeForUser, scoreDisplay } = classifyChessComOutcome(
        g.white?.result,
        g.black?.result,
        perspectiveSide,
        pgn,
      );
      buffer.push({
        id: g.uuid || g.url || `cc_${g.end_time ?? 0}_${buffer.length}`,
        url: g.url ?? '',
        pgn,
        whiteUsername,
        blackUsername,
        whiteRating: g.white?.rating ?? 800,
        blackRating: g.black?.rating ?? 800,
        timeClass: g.time_class ?? 'rapid',
        endTime: g.end_time ?? 0,
        resultLabel: scoreDisplay,
        scoreDisplay,
        outcomeForUser,
        movesCount: countPgnFullMovesFast(pgn),
        perspectiveSide,
        source: 'chesscom',
      });
    }
  }

  const pageItems = buffer.slice(0, params.pageSize);
  const remainingBuffer = buffer.slice(params.pageSize);
  const hasMore = remainingBuffer.length > 0 || idx < params.archives.length;
  return { pageItems, remainingBuffer, nextArchiveIdx: idx, hasMore };
}

async function pullLichessHistoryBatch(params: {
  username: string;
  pageSize: number;
  untilMs?: number;
}): Promise<{
  pageItems: UserHistoryGameItem[];
  nextUntilMs?: number;
  hasMore: boolean;
}> {
  const clean = params.username.trim();
  const limit = params.pageSize + 1;
  const untilParam = params.untilMs ? `&until=${params.untilMs}` : '';
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(clean)}?max=${limit}&pgnInJson=true&clocks=false&evals=false${untilParam}`;

  const res = await fetch(url, {
    headers: { Accept: 'application/x-ndjson' },
  });
  if (res.status === 404) {
    throw new Error(`Không tìm thấy tài khoản "${clean}" trên Lichess.`);
  }
  if (!res.ok) {
    throw new Error('Không thể tải danh sách lịch sử ván đấu từ Lichess lúc này.');
  }

  const rawText = (await res.text()).trim();
  if (!rawText) {
    return { pageItems: [], hasMore: false };
  }

  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const parsedObjects: Array<{
    id?: string;
    createdAt?: number;
    lastMoveAt?: number;
    speed?: string;
    winner?: 'white' | 'black';
    moves?: string;
    pgn?: string;
    players?: {
      white?: { rating?: number; user?: { name?: string; id?: string } };
      black?: { rating?: number; user?: { name?: string; id?: string } };
    };
  }> = [];

  for (const line of lines) {
    try {
      const obj = JSON.parse(line);
      if (obj && typeof obj.pgn === 'string' && obj.pgn.trim()) {
        parsedObjects.push(obj);
      }
    } catch {
      // Skip malformed line
    }
  }

  const hasMore = parsedObjects.length > params.pageSize;
  const slice = parsedObjects.slice(0, params.pageSize);
  const lowerClean = clean.toLowerCase();

  const pageItems: UserHistoryGameItem[] = slice.map((g, idx) => {
    const whiteUsername = g.players?.white?.user?.name ?? 'White';
    const blackUsername = g.players?.black?.user?.name ?? 'Black';
    const perspectiveSide: 'w' | 'b' =
      blackUsername.toLowerCase() === lowerClean
        ? 'b'
        : whiteUsername.toLowerCase() === lowerClean
          ? 'w'
          : (matchKnownPlayerSide(whiteUsername, blackUsername, [lowerClean]) ?? 'w');
    const scoreDisplay =
      g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : '½-½';
    const outcomeForUser: 'win' | 'loss' | 'draw' =
      !g.winner
        ? 'draw'
        : (g.winner === 'white' && perspectiveSide === 'w') ||
            (g.winner === 'black' && perspectiveSide === 'b')
          ? 'win'
          : 'loss';
    const pgn = g.pgn ?? '';
    const plyCount = g.moves ? g.moves.trim().split(/\s+/).filter(Boolean).length : 0;
    const movesCount = plyCount > 0 ? Math.ceil(plyCount / 2) : countPgnFullMovesFast(pgn);
    const tsMs = g.createdAt ?? g.lastMoveAt ?? Date.now();

    return {
      id: g.id || `li_${tsMs}_${idx}`,
      url: g.id ? `https://lichess.org/${g.id}` : '',
      pgn,
      whiteUsername,
      blackUsername,
      whiteRating: g.players?.white?.rating ?? 1200,
      blackRating: g.players?.black?.rating ?? 1200,
      timeClass: g.speed ?? 'rapid',
      endTime: Math.floor(tsMs / 1000),
      resultLabel: scoreDisplay,
      scoreDisplay,
      outcomeForUser,
      movesCount,
      perspectiveSide,
      source: 'lichess',
    };
  });

  const lastObj = slice[slice.length - 1];
  const lastCreatedMs = lastObj?.createdAt ?? lastObj?.lastMoveAt;
  const nextUntilMs = hasMore && lastCreatedMs ? lastCreatedMs - 1 : undefined;

  return { pageItems, nextUntilMs, hasMore };
}

/**
 * Fetches the initial surface-level history page (default 5 games) for a Chess.com or Lichess
 * username WITHOUT running any Stockfish analysis.
 */
export async function fetchUserHistoryFirstPage(
  rawInput: string,
  platform: ExternalChessPlatform = 'chesscom',
  pageSize = 5,
): Promise<UserHistoryPageSession> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Vui lòng nhập Username cần tra cứu lịch sử ván đấu.');
  }
  if (CHESSCOM_GAME_LINK_RE.test(trimmed) || (LICHESS_GAME_URL_RE.test(trimmed) && trimmed.includes('lichess.org'))) {
    throw new Error('Đây là link của 1 ván đấu lẻ — bạn hãy dán vào Ô số 2 (Dán Link ván đấu) bên cạnh nhé!');
  }

  let detectedPlatform = platform;
  let cleanHandle = trimmed.replace(/^@+/, '').trim();

  const ccMember = CHESSCOM_MEMBER_URL_RE.exec(trimmed);
  if (ccMember) {
    detectedPlatform = 'chesscom';
    cleanHandle = ccMember[1];
  } else {
    const liMember = LICHESS_USER_URL_RE.exec(trimmed);
    if (liMember) {
      detectedPlatform = 'lichess';
      cleanHandle = liMember[1];
    }
  }

  if (!BARE_USERNAME_RE.test(cleanHandle)) {
    throw new Error('Username không hợp lệ (chỉ gồm chữ cái, số, dấu gạch dưới hoặc gạch ngang).');
  }

  if (detectedPlatform === 'lichess') {
    const { pageItems, nextUntilMs, hasMore } = await pullLichessHistoryBatch({
      username: cleanHandle,
      pageSize,
    });
    if (pageItems.length === 0) {
      throw new Error(`Tài khoản "${cleanHandle}" chưa có ván đấu công khai nào trên Lichess.`);
    }
    return {
      platform: 'lichess',
      username: cleanHandle,
      items: pageItems,
      hasMore,
      lichessUntilMs: nextUntilMs,
    };
  }

  // Chess.com monthly archives (newest first)
  const archivesRes = await fetch(
    `https://api.chess.com/pub/player/${encodeURIComponent(cleanHandle.toLowerCase())}/games/archives`,
    { headers: { Accept: 'application/json' } },
  );
  if (archivesRes.status === 404) {
    throw new Error(`Không tìm thấy tài khoản "${cleanHandle}" trên Chess.com.`);
  }
  if (!archivesRes.ok) {
    throw new Error('Không thể kết nối tới Chess.com lúc này. Vui lòng thử lại sau giây lát.');
  }

  const archivesJson = (await archivesRes.json()) as { archives?: string[] };
  const archivesNewestFirst = [...(archivesJson.archives ?? [])].reverse();
  if (archivesNewestFirst.length === 0) {
    throw new Error(`Tài khoản "${cleanHandle}" chưa có ván đấu công khai nào trên Chess.com.`);
  }

  const { pageItems, remainingBuffer, nextArchiveIdx, hasMore } = await pullChessComArchiveBatch({
    username: cleanHandle,
    archives: archivesNewestFirst,
    startArchiveIdx: 0,
    existingBuffer: [],
    pageSize,
  });

  if (pageItems.length === 0) {
    throw new Error(`Không tìm thấy ván cờ tiêu chuẩn nào trong lịch sử của "${cleanHandle}".`);
  }

  return {
    platform: 'chesscom',
    username: cleanHandle,
    items: pageItems,
    hasMore,
    chessComArchives: archivesNewestFirst,
    nextArchiveIdx,
    bufferedItems: remainingBuffer,
  };
}

/**
 * Lazily loads the next `pageSize` (default 5) older games into an existing UserHistoryPageSession.
 */
export async function fetchUserHistoryNextPage(
  session: UserHistoryPageSession,
  pageSize = 5,
): Promise<UserHistoryPageSession> {
  if (!session.hasMore) return session;

  if (session.platform === 'lichess') {
    const { pageItems, nextUntilMs, hasMore } = await pullLichessHistoryBatch({
      username: session.username,
      pageSize,
      untilMs: session.lichessUntilMs,
    });
    const existingIds = new Set(session.items.map((x) => x.id));
    const dedupedNew = pageItems.filter((x) => !existingIds.has(x.id));
    return {
      ...session,
      items: [...session.items, ...dedupedNew],
      hasMore: hasMore && dedupedNew.length > 0,
      lichessUntilMs: nextUntilMs,
    };
  }

  const archives = session.chessComArchives ?? [];
  const { pageItems, remainingBuffer, nextArchiveIdx, hasMore } = await pullChessComArchiveBatch({
    username: session.username,
    archives,
    startArchiveIdx: session.nextArchiveIdx ?? 0,
    existingBuffer: session.bufferedItems ?? [],
    pageSize,
  });

  return {
    ...session,
    items: [...session.items, ...pageItems],
    hasMore,
    nextArchiveIdx,
    bufferedItems: remainingBuffer,
  };
}

/**
 * Strictly imports a single game link (Chess.com live/daily/analysis link or Lichess 8-char game URL)
 * for Column 2 of Game Review.
 */
export async function importSingleChessGameLink(
  rawLink: string,
  hints?: ChessImportHints,
): Promise<ChessImportResult> {
  const trimmed = rawLink.trim();
  if (!trimmed) {
    throw new Error('Vui lòng dán đường link ván đấu Chess.com hoặc Lichess.');
  }
  const isChessComGame = CHESSCOM_GAME_LINK_RE.test(trimmed);
  const isLichessGame =
    LICHESS_GAME_URL_RE.test(trimmed) && trimmed.toLowerCase().includes('lichess.org');
  if (!isChessComGame && !isLichessGame) {
    if (BARE_USERNAME_RE.test(trimmed.replace(/^@+/, ''))) {
      throw new Error(
        'Bạn vừa nhập Username — hãy nhập vào Ô số 1 (Lịch sử theo Username) bên trái để xem danh sách trận đấu nhé!',
      );
    }
    throw new Error(
      'Đường link không đúng định dạng ván đấu lẻ (VD: https://www.chess.com/game/live/... hoặc https://lichess.org/xxxxxxxx).',
    );
  }
  return importChessGamesSmart(trimmed, hints);
}

function resolveMatchedPlayerInfo(
  whiteUsername: string | null | undefined,
  blackUsername: string | null | undefined,
  candidates?: Array<string | null | undefined>,
): { side: 'w' | 'b' | null; matchedPlayerUsername?: string } {
  const side = matchKnownPlayerSide(whiteUsername, blackUsername, candidates);
  if (side === 'b') {
    return { side: 'b', matchedPlayerUsername: blackUsername ?? undefined };
  }
  if (side === 'w') {
    return { side: 'w', matchedPlayerUsername: whiteUsername ?? undefined };
  }
  return { side: null };
}

function sanitizePgnAnnotations(rawPgn: string): string {
  const normalized = rawPgn.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const headerLines: string[] = [];
  const bodyLines: string[] = [];
  let inHeaders = true;

  for (const line of lines) {
    const trimmedLine = line.trim();
    if (inHeaders && /^\[[A-Za-z0-9_]+\s+"[^"]*"\]$/.test(trimmedLine)) {
      headerLines.push(trimmedLine);
    } else if (inHeaders && trimmedLine === '') {
      if (headerLines.length > 0) {
        inHeaders = false;
      }
    } else {
      inHeaders = false;
      bodyLines.push(line);
    }
  }

  let body = bodyLines.join('\n');
  body = body.replace(/\{[^}]*\}/g, ' ');
  body = body.replace(/;[^\n]*/g, ' ');
  for (let pass = 0; pass < 4; pass += 1) {
    const next = body.replace(/\(\s*\d+\.[^()]*\)/g, ' ');
    if (next === body) break;
    body = next;
  }
  body = body.replace(/\$\d+/g, ' ');
  body = body.replace(/(\S\s+)\d+\.\.\.\s*/g, '$1');
  body = body.replace(/[ \t]+/g, ' ').trim();

  return headerLines.length > 0 ? `${headerLines.join('\n')}\n\n${body}` : body;
}

function loadPgnWithFallback(cleanPgn: string): Chess {
  const parsed = new Chess();
  try {
    parsed.loadPgn(cleanPgn);
    return parsed;
  } catch {
    const stripped = sanitizePgnAnnotations(cleanPgn);
    const retry = new Chess();
    try {
      retry.loadPgn(stripped);
      return retry;
    } catch {
      throw new Error('Định dạng PGN không hợp lệ. Vui lòng kiểm tra lại.');
    }
  }
}

async function fetchRecentChessComGamesBrowserFallback(
  username: string,
  knownUsernames?: string[],
): Promise<ChessImportResult> {
  const clean = username.trim().toLowerCase();
  if (!clean) {
    throw new Error('Vui lòng nhập tên tài khoản (Username) trên Chess.com.');
  }

  const archivesRes = await fetch(
    `https://api.chess.com/pub/player/${encodeURIComponent(clean)}/games/archives`,
  );
  if (archivesRes.status === 404) {
    throw new Error(`Không tìm thấy tài khoản "${username}" trên Chess.com.`);
  }
  if (!archivesRes.ok) {
    throw new Error('Không thể kết nối tới Chess.com lúc này. Vui lòng thử lại sau.');
  }

  const archivesJson = (await archivesRes.json()) as { archives?: string[] };
  const archives = archivesJson.archives ?? [];
  if (archives.length === 0) {
    throw new Error(`Tài khoản "${username}" chưa có ván đấu công khai nào.`);
  }

  const recentArchives = archives.slice(-2).reverse();
  const collected: ChessComGameSummary[] = [];
  const candidateHandles = [clean, ...(knownUsernames ?? [])];

  for (const archiveUrl of recentArchives) {
    if (collected.length >= 10) break;
    const gamesRes = await fetch(archiveUrl);
    if (!gamesRes.ok) continue;

    const gamesJson = (await gamesRes.json()) as {
      games?: Array<{
        url?: string;
        pgn?: string;
        time_class?: string;
        end_time?: number;
        white?: { username?: string; rating?: number; result?: string };
        black?: { username?: string; rating?: number; result?: string };
      }>;
    };

    const rawGames = (gamesJson.games ?? []).filter((g) => Boolean(g.pgn)).reverse();
    for (const g of rawGames) {
      if (collected.length >= 10) break;
      const whiteUsername = g.white?.username ?? 'White';
      const blackUsername = g.black?.username ?? 'Black';
      const perspectiveSide =
        matchKnownPlayerSide(whiteUsername, blackUsername, candidateHandles) ?? 'w';
      collected.push({
        url: g.url ?? '',
        pgn: g.pgn ?? '',
        whiteUsername,
        blackUsername,
        whiteRating: g.white?.rating ?? 800,
        blackRating: g.black?.rating ?? 800,
        timeClass: g.time_class ?? 'rapid',
        endTime: g.end_time ?? 0,
        resultLabel: `${g.white?.result ?? '?'} - ${g.black?.result ?? '?'}`,
        perspectiveSide,
        source: 'chesscom',
      });
    }
  }

  if (collected.length === 0) {
    throw new Error('Không tải được danh sách ván đấu gần đây.');
  }

  return {
    mode: 'user_games',
    source: 'chesscom',
    username: username.trim(),
    matchedPlayerUsername: username.trim(),
    perspectiveSide: collected[0].perspectiveSide === 'b' ? 'b' : 'w',
    pgn: collected[0].pgn,
    games: collected,
  };
}

async function fetchLichessSingleGameBrowserFallback(
  id8: string,
  colorHint?: string,
  knownUsernames?: string[],
): Promise<ChessImportResult> {
  const res = await fetch(
    `https://lichess.org/game/export/${encodeURIComponent(id8)}?clocks=false&evals=false`,
    { headers: { Accept: 'application/x-chess-pgn, text/plain' } },
  );
  if (res.status === 404) {
    throw new Error(`Không tìm thấy ván đấu Lichess "${id8}".`);
  }
  if (!res.ok) {
    throw new Error('Không thể tải ván đấu từ Lichess lúc này.');
  }

  const pgn = (await res.text()).trim();
  const parsed = loadPgnWithFallback(pgn);
  const h = parsed.header();
  const whiteUsername = h.White || 'White';
  const blackUsername = h.Black || 'Black';
  const matched = resolveMatchedPlayerInfo(whiteUsername, blackUsername, knownUsernames);
  const perspectiveSide: 'w' | 'b' =
    colorHint === 'black'
      ? 'b'
      : colorHint === 'white'
        ? 'w'
        : matched.side ?? 'w';

  return {
    mode: 'single_game',
    source: 'lichess',
    matchedPlayerUsername: matched.matchedPlayerUsername,
    perspectiveSide,
    pgn,
    games: [
      {
        url: `https://lichess.org/${id8}`,
        pgn,
        whiteUsername,
        blackUsername,
        whiteRating: Number(h.WhiteElo) || 1200,
        blackRating: Number(h.BlackElo) || 1200,
        timeClass: 'lichess',
        endTime: Math.floor(Date.now() / 1000),
        resultLabel: h.Result || '*',
        perspectiveSide,
        source: 'lichess',
      },
    ],
  };
}

async function fetchLichessUserGamesBrowserFallback(
  username: string,
  knownUsernames?: string[],
): Promise<ChessImportResult> {
  const clean = username.trim();
  const res = await fetch(
    `https://lichess.org/api/games/user/${encodeURIComponent(clean)}?max=10&clocks=false&evals=false`,
    { headers: { Accept: 'application/x-chess-pgn, text/plain' } },
  );
  if (res.status === 404) {
    throw new Error(`Không tìm thấy tài khoản "${clean}" trên Lichess.`);
  }
  if (!res.ok) {
    throw new Error('Không tải được danh sách ván đấu từ Lichess.');
  }

  const text = (await res.text()).trim();
  if (!text) {
    throw new Error(`Tài khoản "${clean}" chưa có ván đấu công khai nào trên Lichess.`);
  }

  const chunks = text
    .split(/\n\n(?=\[Event\s)/)
    .map((c) => c.trim())
    .filter(Boolean);
  const games: ChessComGameSummary[] = [];
  const candidateHandles = [clean, ...(knownUsernames ?? [])];

  for (const chunk of chunks.slice(0, 10)) {
    try {
      const parsed = loadPgnWithFallback(chunk);
      const h = parsed.header();
      const whiteUsername = h.White || 'White';
      const blackUsername = h.Black || 'Black';
      const perspectiveSide =
        matchKnownPlayerSide(whiteUsername, blackUsername, candidateHandles) ?? 'w';
      games.push({
        url: h.Site || '',
        pgn: chunk,
        whiteUsername,
        blackUsername,
        whiteRating: Number(h.WhiteElo) || 1200,
        blackRating: Number(h.BlackElo) || 1200,
        timeClass: 'lichess',
        endTime: Math.floor(Date.now() / 1000),
        resultLabel: h.Result || '*',
        perspectiveSide,
        source: 'lichess',
      });
    } catch {
      // Skip non-standard variant PGN
    }
  }

  if (games.length === 0) {
    throw new Error(`Không đọc được ván cờ tiêu chuẩn nào của "${clean}" trên Lichess.`);
  }

  return {
    mode: 'user_games',
    source: 'lichess',
    username: clean,
    matchedPlayerUsername: clean,
    perspectiveSide: games[0].perspectiveSide === 'b' ? 'b' : 'w',
    pgn: games[0].pgn,
    games,
  };
}

export async function importChessGamesSmart(
  rawQuery: string,
  hints?: ChessImportHints,
): Promise<ChessImportResult> {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    throw new Error('Vui lòng dán link ván đấu Chess.com / Lichess hoặc nhập Username.');
  }

  const knownUsernames = hints?.knownUsernames?.filter((u) => Boolean(u && u.trim()));

  let apiValidationError: Error | null = null;
  try {
    const res = await fetch('/api/chess/import', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        query: trimmed,
        knownUsernames,
      }),
    });

    let data:
      | (Partial<ChessImportResult> & {
          ok?: boolean;
          error?: string;
        })
      | null = null;
    try {
      data = (await res.json()) as Partial<ChessImportResult> & {
        ok?: boolean;
        error?: string;
      };
    } catch {
      data = null;
    }

    if (res.ok && data?.ok && typeof data.pgn === 'string') {
      const games = Array.isArray(data.games) ? data.games : [];
      const firstGame = games[0];
      const clientMatch =
        !data.matchedPlayerUsername && firstGame
          ? resolveMatchedPlayerInfo(
              firstGame.whiteUsername,
              firstGame.blackUsername,
              knownUsernames,
            )
          : { side: null };
      const resolvedSide =
        data.matchedPlayerUsername
          ? data.perspectiveSide === 'b'
            ? 'b'
            : 'w'
          : clientMatch.side ?? (data.perspectiveSide === 'b' ? 'b' : 'w');

      return {
        mode: data.mode === 'user_games' ? 'user_games' : 'single_game',
        source: data.source ?? 'chesscom',
        username: data.username,
        matchedPlayerUsername:
          data.matchedPlayerUsername ?? clientMatch.matchedPlayerUsername,
        perspectiveSide: resolvedSide,
        pgn: data.pgn,
        games,
      };
    }

    if (res.status === 400 && data?.error) {
      apiValidationError = new Error(data.error);
    }
  } catch {
    // /api/chess/import unreachable -> use direct browser fallback below
  }

  if (apiValidationError) {
    throw apiValidationError;
  }

  if (RAW_PGN_RE.test(trimmed)) {
    const parsed = loadPgnWithFallback(trimmed);
    const h = parsed.header();
    const whiteUsername = h.White || 'Quân Trắng';
    const blackUsername = h.Black || 'Quân Đen';
    const matched = resolveMatchedPlayerInfo(whiteUsername, blackUsername, knownUsernames);
    const perspectiveSide = matched.side ?? 'w';
    return {
      mode: 'single_game',
      source: 'pgn',
      matchedPlayerUsername: matched.matchedPlayerUsername,
      perspectiveSide,
      pgn: trimmed,
      games: [
        {
          url: h.Site || '',
          pgn: trimmed,
          whiteUsername,
          blackUsername,
          whiteRating: Number(h.WhiteElo) || 1000,
          blackRating: Number(h.BlackElo) || 1000,
          timeClass: 'pgn',
          endTime: Math.floor(Date.now() / 1000),
          resultLabel: h.Result || '*',
          perspectiveSide,
          source: 'pgn',
        },
      ],
    };
  }

  const liGameMatch = LICHESS_GAME_URL_RE.exec(trimmed);
  if (liGameMatch && trimmed.toLowerCase().includes('lichess.org')) {
    return fetchLichessSingleGameBrowserFallback(
      liGameMatch[1],
      liGameMatch[2]?.toLowerCase(),
      knownUsernames,
    );
  }

  const liUserMatch = LICHESS_USER_URL_RE.exec(trimmed);
  if (liUserMatch) {
    return fetchLichessUserGamesBrowserFallback(liUserMatch[1], knownUsernames);
  }

  const ccMemberMatch = CHESSCOM_MEMBER_URL_RE.exec(trimmed);
  if (ccMemberMatch) {
    return fetchRecentChessComGamesBrowserFallback(ccMemberMatch[1], knownUsernames);
  }

  const cleanUser = trimmed.replace(/^@/, '').trim();
  if (BARE_USERNAME_RE.test(cleanUser)) {
    return fetchRecentChessComGamesBrowserFallback(cleanUser, knownUsernames);
  }

  throw new Error(
    'Không thể nhận diện hoặc tải link ván đấu này trực tiếp trên trình duyệt. Hãy nhập Username Chess.com hoặc dán mã PGN.',
  );
}

export async function fetchRecentChessComGames(username: string): Promise<ChessComGameSummary[]> {
  const clean = username.trim();
  if (!clean) {
    throw new Error('Vui lòng nhập tên tài khoản (Username) trên Chess.com.');
  }
  const result = await importChessGamesSmart(clean);
  return result.games;
}

function createEmptyQualityCounts(): MoveQualityCounts {
  return {
    brilliant: 0,
    great: 0,
    tricky: 0,
    best: 0,
    excellent: 0,
    book: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

function parsePgnSideOutcomeScores(resultTag?: string): {
  whiteScore: number | undefined;
  blackScore: number | undefined;
} {
  const clean = (resultTag ?? '').trim();
  if (clean === '1-0') return { whiteScore: 1, blackScore: 0 };
  if (clean === '0-1') return { whiteScore: 0, blackScore: 1 };
  if (clean === '1/2-1/2' || clean === '½-½') return { whiteScore: 0.5, blackScore: 0.5 };
  return { whiteScore: undefined, blackScore: undefined };
}

function parseOptionalRating(
  rawHeader?: string | null,
  playerLabel?: string | null,
): number | undefined {
  if (rawHeader) {
    const num = Number(rawHeader);
    if (Number.isFinite(num) && num >= 100 && num <= 4000) {
      return Math.round(num);
    }
  }
  if (playerLabel) {
    const match = /\((\d{3,4})\)/.exec(playerLabel);
    if (match) {
      const num = Number(match[1]);
      if (Number.isFinite(num) && num >= 100 && num <= 4000) {
        return num;
      }
    }
  }
  return undefined;
}

function prepareReplayFromPgn(pgn: string): {
  headers: Record<string, string>;
  limitedHistory: Move[];
  initialFen: string;
} {
  const cleanPgn = pgn.trim();
  if (!cleanPgn) {
    throw new Error('Vui lòng dán mã PGN hoặc chọn một ván đấu mẫu.');
  }
  const parsed = loadPgnWithFallback(cleanPgn);
  const headers = parsed.header() as Record<string, string>;
  const history = parsed.history({ verbose: true });
  if (history.length === 0) {
    throw new Error('Ván đấu chưa có nước đi nào để phân tích.');
  }

  const customStartFen =
    headers.FEN &&
    headers.FEN !== 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
      ? headers.FEN
      : undefined;

  let replay: Chess;
  try {
    replay = customStartFen ? new Chess(customStartFen) : new Chess();
  } catch {
    replay = new Chess();
  }

  return {
    headers,
    limitedHistory: history.slice(0, MAX_ANALYSIS_PLIES),
    initialFen: replay.fen(),
  };
}

function buildReviewSummaryVi(
  analyzedMoves: AnalyzedMove[],
  whiteAccuracy: number,
  blackAccuracy: number,
): string {
  const brilliantCount = analyzedMoves.filter((m) => m.quality === 'brilliant').length;
  const trickyCount = analyzedMoves.filter((m) => m.quality === 'tricky').length;
  const blunders = analyzedMoves.filter(
    (m) => m.quality === 'blunder' || m.quality === 'mistake' || m.quality === 'miss',
  ).length;
  if (brilliantCount > 0 && trickyCount > 0) {
    return `Ván đấu kịch tính với ${brilliantCount} nước Thiên tài (!!) và ${trickyCount} nước gài bẫy Hiểm hóc (!?)! Trắng đạt ${whiteAccuracy}%, Đen đạt ${blackAccuracy}%.`;
  }
  if (brilliantCount > 0) {
    return `Ván đấu bùng nổ với ${brilliantCount} nước đi Thiên tài (!!)! Trắng đạt ${whiteAccuracy}%, Đen đạt ${blackAccuracy}%. Bấm vào từng mốc nổi bật để xem phân tích chi tiết.`;
  }
  if (trickyCount > 0) {
    return `Ván đấu có ${trickyCount} nước gài bẫy Hiểm hóc (!?) tạo áp lực lớn (Trắng ${whiteAccuracy}% · Đen ${blackAccuracy}%). Bấm vào huy hiệu tím !? để xem ý đồ chiến thuật.`;
  }
  if (blunders === 0) {
    return `Ván đấu rất chặt chẽ! Trắng đạt độ chính xác ${whiteAccuracy}%, Đen đạt ${blackAccuracy}%. Không có sai lầm lớn nào.`;
  }
  return `Ván đấu có ${blunders} bước ngoặt sai lầm đáng chú ý (Trắng ${whiteAccuracy}% · Đen ${blackAccuracy}%). Hãy bấm vào nước đánh dấu đỏ/cam để xem cách đi chuẩn xác hơn.`;
}

function isTacticalPunishmentCandidate(
  fenBefore: string,
  candidateUci: string | null | undefined,
  playedUci: string,
  bestWinPctPov: number,
  secondBestWinPctPov: number | null,
): boolean {
  if (!candidateUci || candidateUci.length < 4 || candidateUci === playedUci) return false;
  try {
    const sim = new Chess(fenBefore);
    const mv = applyUciMove(sim, candidateUci);
    if (!mv) return false;
    if (mv.captured && PIECE_VALUE_CP[mv.captured] - seeGain(sim, mv.to) >= 85) {
      return true;
    }
    if (mv.promotion) return true;
    if (sim.inCheck() && secondBestWinPctPov !== null && bestWinPctPov - secondBestWinPctPov >= 8) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

const livePositionEvalCache = new Map<
  string,
  Awaited<ReturnType<typeof evaluatePositionsWithStockfish>>[number]
>();
const inFlightLivePosEval = new Map<
  string,
  Promise<Awaited<ReturnType<typeof evaluatePositionsWithStockfish>>[number]>
>();

function cacheLivePosEval(
  fen: string,
  posEval: Awaited<ReturnType<typeof evaluatePositionsWithStockfish>>[number],
): void {
  if (livePositionEvalCache.size >= 64) {
    const oldest = livePositionEvalCache.keys().next().value;
    if (oldest) livePositionEvalCache.delete(oldest);
  }
  livePositionEvalCache.set(fen, posEval);
}

function evalSingleLiveFenDedup(
  fen: string,
  depth = 8,
  maxNodes = 2400,
): Promise<Awaited<ReturnType<typeof evaluatePositionsWithStockfish>>[number]> {
  const cached = livePositionEvalCache.get(fen);
  if (cached) return Promise.resolve(cached);
  const running = inFlightLivePosEval.get(fen);
  if (running) return running;

  const task = evaluatePositionsWithStockfish([fen], {
    depth,
    maxNodes,
    resetHash: false,
    reverseTraversal: false,
  })
    .then(([pos]) => {
      if (pos) cacheLivePosEval(fen, pos);
      return pos;
    })
    .finally(() => {
      inFlightLivePosEval.delete(fen);
    });

  inFlightLivePosEval.set(fen, task);
  return task;
}

/**
 * Silently evaluates the current board position while the player is thinking,
 * cutting post-move blunder/mistake detection time to ~35-50ms!
 */
export async function prewarmLivePositionWithStockfish(fen: string): Promise<void> {
  if (!fen || livePositionEvalCache.has(fen) || inFlightLivePosEval.has(fen)) return;
  try {
    await evalSingleLiveFenDedup(fen, 8, 2600);
  } catch {
    // Best-effort idle prewarm
  }
}

export async function analyzeSingleMoveWithStockfish(
  fenBefore: string,
  moveSanOrUci: string,
  options?: { liveFast?: boolean; moverElo?: number },
): Promise<{ analysis: CoachMoveAnalysis | null; evalAfterCp: number }> {
  const beforeChess = new Chess(fenBefore);
  const afterChess = new Chess(fenBefore);
  const side = beforeChess.turn();
  const sign = side === 'w' ? 1 : -1;

  let playedMove: Move | null = null;
  try {
    playedMove = afterChess.move(moveSanOrUci);
  } catch {
    playedMove = applyUciMove(afterChess, moveSanOrUci);
  }
  if (!playedMove) {
    return { analysis: null, evalAfterCp: 0 };
  }

  const fenAfter = afterChess.fen();
  const playedUci = moveToUci(playedMove);
  const isLiveFast = Boolean(options?.liveFast);

  let curPos: Awaited<ReturnType<typeof evaluatePositionsWithStockfish>>[number];
  let nextPos: Awaited<ReturnType<typeof evaluatePositionsWithStockfish>>[number];

  if (isLiveFast) {
    [curPos, nextPos] = await Promise.all([
      evalSingleLiveFenDedup(fenBefore, 8, 2600),
      evalSingleLiveFenDedup(fenAfter, 8, 2400),
    ]);
  } else {
    [curPos, nextPos] = await evaluatePositionsWithStockfish([fenBefore, fenAfter], {
      depth: 12,
      maxNodes: 28000,
      resetHash: false,
      reverseTraversal: true,
    });
    cacheLivePosEval(fenBefore, curPos);
    cacheLivePosEval(fenAfter, nextPos);
  }

  const evalAfterCp = nextPos.pv1.scoreWhiteCp;
  let bestMoveUci = curPos.pv1.uci || playedUci;
  const bestTrial = new Chess(fenBefore);
  const bestMoveObj =
    bestMoveUci === playedUci ? playedMove : applyUciMove(bestTrial, bestMoveUci);
  let bestMoveSan = bestMoveObj?.san ?? playedMove.san;
  if (!bestMoveObj) bestMoveUci = playedUci;

  let bestPov = sign * curPos.pv1.scoreWhiteCp;
  let playedWhiteCp: number;
  let playedMateWhite: number | null;

  if (playedUci === curPos.pv1.uci) {
    playedWhiteCp = curPos.pv1.scoreWhiteCp;
    playedMateWhite = curPos.pv1.mateWhite;
  } else if (curPos.pv2 && playedUci === curPos.pv2.uci) {
    playedWhiteCp = curPos.pv2.scoreWhiteCp;
    playedMateWhite = curPos.pv2.mateWhite;
  } else {
    playedWhiteCp = nextPos.pv1.scoreWhiteCp;
    playedMateWhite = nextPos.isCheckmate
      ? side === 'w'
        ? 1
        : -1
      : nextPos.pv1.mateWhite;
  }

  const playedPov = sign * playedWhiteCp;
  if (playedPov >= bestPov) {
    bestPov = playedPov;
    bestMoveUci = playedUci;
    bestMoveSan = playedMove.san;
  }

  const clampedBest = Math.max(-1500, Math.min(1500, bestPov));
  const clampedPlayed = Math.max(-1500, Math.min(1500, playedPov));
  const cpLoss =
    playedPov >= bestPov ? 0 : Math.max(0, Math.round(clampedBest - clampedPlayed));

  const bestWinPctPov = winPctFromCp(bestPov);
  const playedWinPctPov = winPctFromCp(playedPov);
  const secondBestWinPctPov = curPos.pv2
    ? winPctFromCp(sign * curPos.pv2.scoreWhiteCp)
    : null;
  const bestMateInPov =
    curPos.pv1.mateWhite !== null && curPos.pv1.mateWhite !== 0
      ? sign * curPos.pv1.mateWhite
      : null;
  const secondBestMateInPov =
    curPos.pv2 && curPos.pv2.mateWhite !== null && curPos.pv2.mateWhite !== 0
      ? sign * curPos.pv2.mateWhite
      : null;
  const playedMateInPov =
    playedMateWhite !== null && playedMateWhite !== 0
      ? sign * playedMateWhite
      : nextPos.isCheckmate
        ? 1
        : null;

  const isCheckmate = nextPos.isCheckmate || afterChess.isCheckmate();
  const inBook = beforeChess.moveNumber() <= 10 && isBookMove(fenBefore, playedUci);

  const matBefore = getMaterialBalanceCp(beforeChess);
  const matAfter = getMaterialBalanceCp(afterChess);
  const preMaterialLeadPovCp = sign * matBefore;
  const matDiffPov = sign * (matAfter - matBefore);

  const sacrifice =
    !inBook && !isCheckmate
      ? detectGenuineSacrifice(beforeChess, afterChess, playedMove)
      : null;

  const oppSign = -sign;
  const oppPv1WinPct = winPctFromCp(oppSign * nextPos.pv1.scoreWhiteCp);
  const oppPv2WinPct = nextPos.pv2
    ? winPctFromCp(oppSign * nextPos.pv2.scoreWhiteCp)
    : null;
  const oppSharpness =
    nextPos.isTerminal || oppPv2WinPct === null
      ? 0
      : Math.max(0, oppPv1WinPct - oppPv2WinPct);
  const oppMateIn =
    nextPos.pv1.mateWhite !== null && nextPos.pv1.mateWhite !== 0
      ? oppSign * nextPos.pv1.mateWhite
      : null;
  const oppBestUci = nextPos.isTerminal ? null : (nextPos.pv1.uci || null);
  const trickySignals =
    !inBook && !isCheckmate
      ? extractTrickySignals({
          beforeChess,
          afterChess,
          playedMove,
          bestMoveUci,
          oppBestUci,
        })
      : null;

  const hadNonSacMateIn1 =
    sacrifice !== null && bestWinPctPov > 85
      ? beforeChess.moves({ verbose: true }).some((m) => {
          beforeChess.move(m);
          const mated = beforeChess.isCheckmate();
          beforeChess.undo();
          return mated;
        })
      : false;

  const isUndefendedFreeCapture = Boolean(
    playedMove.captured &&
      PIECE_VALUE_CP[playedMove.captured] >= 300 &&
      seeGain(afterChess, playedMove.to) === 0,
  );

  const pv2NearEqual =
    curPos.pv2 !== null && sign * curPos.pv1.scoreWhiteCp - sign * curPos.pv2.scoreWhiteCp <= 25;
  const bestMoveIsTacticalShot =
    isTacticalPunishmentCandidate(
      fenBefore,
      bestMoveUci,
      playedUci,
      bestWinPctPov,
      secondBestWinPctPov,
    ) ||
    (pv2NearEqual &&
      isTacticalPunishmentCandidate(
        fenBefore,
        curPos.pv2?.uci,
        playedUci,
        bestWinPctPov,
        secondBestWinPctPov,
      ));

  const quality = classifyChessComMoveV2({
    inBook,
    isCheckmate,
    playedUci,
    bestUci: bestMoveUci,
    cpLoss,
    beforeWinPctPov: bestWinPctPov,
    bestWinPctPov,
    playedWinPctPov,
    secondBestWinPctPov,
    secondBestMateInPov,
    bestMateInPov,
    legalMoveCount: curPos.legalMoveCount,
    sacrifice,
    playedMateInPov,
    preMaterialLeadPovCp,
    hadNonSacMateIn1,
    isRoutineRecapture: false,
    isUndefendedFreeCapture,
    isUnderpromotion: Boolean(playedMove.promotion && playedMove.promotion !== 'q'),
    hasFailingAlternativeCapture: false,
    bestMoveIsTacticalShot,
    moverElo: options?.moverElo,
    oppSharpness,
    oppMateIn,
    trickySignals,
  });

  const narrative = buildCoachMoveNarrative({
    playedMove,
    beforeChess,
    afterChess,
    quality,
    bestMoveSan,
    cpLoss,
    matDiffPov,
    sacrifice: quality === 'brilliant' ? sacrifice : null,
    punishmentUci: oppBestUci,
  });

  return {
    analysis: {
      quality,
      motif: narrative.motif,
      cpLoss,
      bestMoveUci,
      bestMoveSan,
      coachSpeechVi: narrative.coachSpeechVi,
      coachSpeechActorVi: narrative.coachSpeechActorVi,
      highlightSquares: narrative.highlightSquares,
      sacrificedPiece: sacrifice?.sacrificedPiece ?? null,
      sacrificedSquare: sacrifice?.sacrificedSquare ?? null,
      netSacrificeCp: sacrifice?.netSacrificeCp,
    },
    evalAfterCp,
  };
}

export async function analyzeFullGamePgnWithStockfish(
  pgn: string,
  options?: AnalyzeFullGameOptions,
): Promise<GameReviewReport> {
  const { headers, limitedHistory, initialFen } = prepareReplayFromPgn(pgn);
  const replay = new Chess(initialFen);

  const fens: string[] = [initialFen];
  const moveNumbers: number[] = [];
  const appliedMoves: Move[] = [];

  for (const m of limitedHistory) {
    moveNumbers.push(replay.moveNumber());
    const applied = replay.move(m.san);
    appliedMoves.push(applied);
    fens.push(replay.fen());
  }

  const totalMoves = appliedMoves.length;
  const pos = await evaluatePositionsWithStockfish(fens, {
    depth: 13,
    maxNodes: 42000,
    reverseTraversal: true,
    onPositionDone: (done) => {
      options?.onProgress?.(Math.min(totalMoves, done), totalMoves);
    },
  });

  const initialEvalCp = pos[0]?.pv1.scoreWhiteCp ?? 0;
  const whiteElo = parseOptionalRating(headers.WhiteElo, headers.White);
  const blackElo = parseOptionalRating(headers.BlackElo, headers.Black);
  const whiteWinPcts: number[] = [winPctFromCp(initialEvalCp)];
  const whiteItems: Array<{ plyIdx: number; acc: number; isBook?: boolean }> = [];
  const blackItems: Array<{ plyIdx: number; acc: number; isBook?: boolean }> = [];
  const whiteQualityCounts = createEmptyQualityCounts();
  const blackQualityCounts = createEmptyQualityCounts();
  const analyzedMoves: AnalyzedMove[] = [];

  let maxEpSwing = -1;
  let keyMomentPly: number | null = null;
  let prevPlyEpLost = 0;

  for (let i = 0; i < totalMoves; i += 1) {
    const move = appliedMoves[i];
    const side = move.color;
    const sign = side === 'w' ? 1 : -1;
    const playedUci = moveToUci(move);
    const fenBefore = fens[i];
    const fenAfter = fens[i + 1];
    const curPos = pos[i];
    const nextPos = pos[i + 1];

    const evalBeforeCp = curPos.pv1.scoreWhiteCp;
    const evalAfterCp = nextPos.pv1.scoreWhiteCp;
    whiteWinPcts.push(winPctFromCp(evalAfterCp));

    let bestMoveUci = curPos.pv1.uci || playedUci;
    const bestTrial = new Chess(fenBefore);
    const bestMoveObj =
      bestMoveUci === playedUci ? move : applyUciMove(bestTrial, bestMoveUci);
    let bestMoveSan = bestMoveObj?.san ?? move.san;
    if (!bestMoveObj) bestMoveUci = playedUci;

    let bestPov = sign * curPos.pv1.scoreWhiteCp;
    let playedWhiteCp: number;
    let playedMateWhite: number | null;

    if (playedUci === curPos.pv1.uci) {
      playedWhiteCp = curPos.pv1.scoreWhiteCp;
      playedMateWhite = curPos.pv1.mateWhite;
    } else if (curPos.pv2 && playedUci === curPos.pv2.uci) {
      playedWhiteCp = curPos.pv2.scoreWhiteCp;
      playedMateWhite = curPos.pv2.mateWhite;
    } else {
      playedWhiteCp = nextPos.pv1.scoreWhiteCp;
      playedMateWhite = nextPos.isCheckmate
        ? side === 'w'
          ? 1
          : -1
        : nextPos.pv1.mateWhite;
    }

    const playedPov = sign * playedWhiteCp;
    if (playedPov >= bestPov) {
      bestPov = playedPov;
      bestMoveUci = playedUci;
      bestMoveSan = move.san;
    }

    const clampedBest = Math.max(-1500, Math.min(1500, bestPov));
    const clampedPlayed = Math.max(-1500, Math.min(1500, playedPov));
    const cpLoss =
      playedPov >= bestPov ? 0 : Math.max(0, Math.round(clampedBest - clampedPlayed));

    const bestWinPctPov = winPctFromCp(bestPov);
    const playedWinPctPov = winPctFromCp(playedPov);
    const epLost =
      playedPov >= bestPov
        ? 0
        : Math.max(0, (bestWinPctPov - playedWinPctPov) / 100);

    const beforeWinPctPov = bestWinPctPov;
    const priorWinPctPov =
      i > 0 ? winPctFromCp(sign * pos[i - 1].pv1.scoreWhiteCp) : bestWinPctPov;
    const secondBestMoveUci = curPos.pv2?.uci ?? null;
    const secondBestWinPctPov = curPos.pv2
      ? winPctFromCp(sign * curPos.pv2.scoreWhiteCp)
      : null;
    const bestMateInPov =
      curPos.pv1.mateWhite !== null && curPos.pv1.mateWhite !== 0
        ? sign * curPos.pv1.mateWhite
        : null;
    const secondBestMateInPov =
      curPos.pv2 && curPos.pv2.mateWhite !== null && curPos.pv2.mateWhite !== 0
        ? sign * curPos.pv2.mateWhite
        : null;

    const playedMateInPov =
      playedMateWhite !== null && playedMateWhite !== 0
        ? sign * playedMateWhite
        : nextPos.isCheckmate
          ? 1
          : null;

    const beforeChess = new Chess(fenBefore);
    const afterChess = new Chess(fenAfter);
    const prevMoverAfterChess = i >= 2 ? new Chess(fens[i - 1]) : null;
    const isCheckmate = nextPos.isCheckmate || afterChess.isCheckmate();
    const inBook = i < 24 && isBookMove(fenBefore, playedUci);

    const matBefore = getMaterialBalanceCp(beforeChess);
    const matAfter = getMaterialBalanceCp(afterChess);
    const preMaterialLeadPovCp = sign * matBefore;
    const matDiffPov = sign * (matAfter - matBefore);

    const nextMoverMove = i + 2 < totalMoves ? appliedMoves[i + 2] : null;
    const sacrifice =
      !inBook && !isCheckmate
        ? detectGenuineSacrifice(beforeChess, afterChess, move, prevMoverAfterChess, nextMoverMove)
        : null;

    const hadNonSacMateIn1 =
      sacrifice !== null && beforeWinPctPov > 93
        ? beforeChess.moves({ verbose: true }).some((m) => {
            beforeChess.move(m);
            const mated = beforeChess.isCheckmate();
            beforeChess.undo();
            return mated;
          })
        : false;

    const prevMove = i > 0 ? appliedMoves[i - 1] : null;
    const isRoutineRecapture = Boolean(
      move.captured && prevMove?.captured && prevMove.to === move.to,
    );
    const isUndefendedFreeCapture = Boolean(
      move.captured &&
        PIECE_VALUE_CP[move.captured] >= 300 &&
        seeGain(afterChess, move.to) === 0,
    );
    const isUnderpromotion = Boolean(move.promotion && move.promotion !== 'q');
    const hasFailingAlternativeCapture = Boolean(
      move.captured &&
        secondBestWinPctPov !== null &&
        secondBestWinPctPov < 75 &&
        beforeChess.moves({ verbose: true }).filter((m) => Boolean(m.captured)).length >= 2,
    );

    const pv2NearBest =
      curPos.pv2 !== null && bestPov - sign * curPos.pv2.scoreWhiteCp <= 25;
    const bestMoveIsTacticalShot =
      isTacticalPunishmentCandidate(
        fenBefore,
        bestMoveUci,
        playedUci,
        bestWinPctPov,
        secondBestWinPctPov,
      ) ||
      (pv2NearBest &&
        isTacticalPunishmentCandidate(
          fenBefore,
          secondBestMoveUci,
          playedUci,
          bestWinPctPov,
          secondBestWinPctPov,
        ));

    const moverElo = side === 'w' ? whiteElo : blackElo;
    const oppSign = -sign;
    const oppPv1WinPct = winPctFromCp(oppSign * nextPos.pv1.scoreWhiteCp);
    const oppPv2WinPct = nextPos.pv2
      ? winPctFromCp(oppSign * nextPos.pv2.scoreWhiteCp)
      : null;
    const oppSharpness =
      nextPos.isTerminal || oppPv2WinPct === null
        ? 0
        : Math.max(0, oppPv1WinPct - oppPv2WinPct);
    const oppMateIn =
      nextPos.pv1.mateWhite !== null && nextPos.pv1.mateWhite !== 0
        ? oppSign * nextPos.pv1.mateWhite
        : null;
    const oppBestUci = nextPos.isTerminal ? null : (nextPos.pv1.uci || null);
    const trickySignals =
      !inBook && !isCheckmate
        ? extractTrickySignals({
            beforeChess,
            afterChess,
            playedMove: move,
            bestMoveUci,
            oppBestUci,
          })
        : null;

    const quality = classifyChessComMoveV2({
      inBook,
      isCheckmate,
      playedUci,
      bestUci: bestMoveUci,
      cpLoss,
      beforeWinPctPov,
      priorWinPctPov,
      bestWinPctPov,
      playedWinPctPov,
      secondBestWinPctPov,
      secondBestMateInPov,
      bestMateInPov,
      legalMoveCount: curPos.legalMoveCount,
      sacrifice,
      playedMateInPov,
      preMaterialLeadPovCp,
      hadNonSacMateIn1,
      isRoutineRecapture,
      isUndefendedFreeCapture,
      isUnderpromotion,
      hasFailingAlternativeCapture,
      prevOppEpLost: i > 0 ? prevPlyEpLost : 0,
      bestMoveIsTacticalShot,
      moverElo,
      oppSharpness,
      oppMateIn,
      trickySignals,
    });
    prevPlyEpLost = epLost;

    const isExactBestOrBookOrBrilliant =
      quality === 'book' ||
      quality === 'brilliant' ||
      quality === 'great' ||
      playedUci === bestMoveUci ||
      epLost === 0;

    const moveAccuracy = computeMoveAccuracy(
      bestWinPctPov,
      playedWinPctPov,
      isExactBestOrBookOrBrilliant,
      cpLoss,
      Math.abs(evalBeforeCp),
    );

    if (side === 'w') {
      whiteItems.push({ plyIdx: i, acc: moveAccuracy, isBook: quality === 'book' });
      whiteQualityCounts[quality] += 1;
    } else {
      blackItems.push({ plyIdx: i, acc: moveAccuracy, isBook: quality === 'book' });
      blackQualityCounts[quality] += 1;
    }

    const momentWeight =
      quality === 'brilliant'
        ? Math.max(epLost, 0.25)
        : quality === 'tricky'
          ? Math.max(epLost, 0.14)
          : epLost;
    if (momentWeight > maxEpSwing) {
      maxEpSwing = momentWeight;
      keyMomentPly = i + 1;
    }

    const punishmentUci = nextPos.isTerminal ? null : (nextPos.pv1.uci || null);
    const narrative = buildCoachMoveNarrative({
      playedMove: move,
      beforeChess,
      afterChess,
      quality,
      bestMoveSan,
      cpLoss,
      matDiffPov,
      sacrifice: quality === 'brilliant' ? sacrifice : null,
      punishmentUci,
    });

    const visualAnnotations = extractMoveVisualAnnotations({
      fenBefore,
      uci: playedUci,
      fenAfter,
      quality,
      bestMoveUci,
      bestMoveSan,
      punishmentUci,
      sacrificedSquare: sacrifice?.sacrificedSquare ?? null,
    });

    analyzedMoves.push({
      ply: i + 1,
      moveNumber: moveNumbers[i],
      side,
      san: move.san,
      uci: playedUci,
      fenBefore,
      fenAfter,
      evalBeforeCp,
      evalAfterCp,
      cpLoss,
      quality,
      bestMoveUci,
      bestMoveSan,
      motif: narrative.motif,
      coachSpeechVi: narrative.coachSpeechVi,
      coachSpeechActorVi: narrative.coachSpeechActorVi,
      highlightSquares: narrative.highlightSquares,
      coachArrows: visualAnnotations.arrows,
      punishmentUci,
      explainSpeechVi: visualAnnotations.explainSpeechVi,
      winPctBefore: Math.round(winPctFromCp(evalBeforeCp) * 10) / 10,
      winPctAfter: Math.round(winPctFromCp(evalAfterCp) * 10) / 10,
      epLost: Math.round(epLost * 1000) / 1000,
      moveAccuracy,
      mateIn: nextPos.pv1.mateWhite,
      secondBestMoveUci,
      secondBestWinPctPov:
        secondBestWinPctPov !== null ? Math.round(secondBestWinPctPov * 10) / 10 : null,
      sacrificedPiece: sacrifice?.sacrificedPiece ?? null,
      sacrificedSquare: sacrifice?.sacrificedSquare ?? null,
      netSacrificeCp: sacrifice?.netSacrificeCp,
      oppSharpness: Math.round(oppSharpness * 10) / 10,
    });
  }

  const whiteAccuracy = computeGameAccuracy(whiteWinPcts, whiteItems);
  const blackAccuracy = computeGameAccuracy(whiteWinPcts, blackItems);
  const { whiteScore, blackScore } = parsePgnSideOutcomeScores(headers.Result);
  const whiteEstimatedElo = estimateGamePerformanceElo(
    whiteAccuracy,
    whiteElo,
    blackElo,
    whiteScore,
  );
  const blackEstimatedElo = estimateGamePerformanceElo(
    blackAccuracy,
    blackElo,
    whiteElo,
    blackScore,
  );

  return {
    id: `review-${Date.now()}`,
    whiteName: headers.White || 'Quân Trắng',
    blackName: headers.Black || 'Quân Đen',
    whiteElo,
    blackElo,
    result: headers.Result || '*',
    whiteAccuracy,
    blackAccuracy,
    whiteEstimatedElo,
    blackEstimatedElo,
    whiteQualityCounts,
    blackQualityCounts,
    perspectiveSide: options?.perspectiveSide === 'b' ? 'b' : 'w',
    initialFen,
    initialEvalCp,
    engineLabel: 'Stockfish 19 NNUE',
    moves: analyzedMoves,
    keyMomentPly,
    summaryVi: buildReviewSummaryVi(analyzedMoves, whiteAccuracy, blackAccuracy),
  };
}

export function analyzeFullGamePgn(
  pgn: string,
  options?: AnalyzeFullGameOptions,
): GameReviewReport {
  const { headers, limitedHistory, initialFen } = prepareReplayFromPgn(pgn);
  const replay = new Chess(initialFen);

  const analyzedMoves: AnalyzedMove[] = [];
  const initialEvalCp = evaluatePositionBalancedCp(initialFen);
  const whiteWinPcts: number[] = [winPctFromCp(initialEvalCp)];
  const whiteItems: Array<{ plyIdx: number; acc: number; isBook?: boolean }> = [];
  const blackItems: Array<{ plyIdx: number; acc: number; isBook?: boolean }> = [];
  const whiteQualityCounts = createEmptyQualityCounts();
  const blackQualityCounts = createEmptyQualityCounts();
  let maxCpSwing = -1;
  let keyMomentPly: number | null = null;
  let currentEvalCp = initialEvalCp;

  for (let i = 0; i < limitedHistory.length; i += 1) {
    const move = limitedHistory[i];
    const side = move.color;
    const sign = side === 'w' ? 1 : -1;
    const fenBefore = replay.fen();
    const moveNumber = replay.moveNumber();
    const evalBeforeCp = currentEvalCp;

    const coachResult = analyzeSingleMoveWithCoach(fenBefore, move.san);
    replay.move(move.san);
    const fenAfter = replay.fen();
    const evalAfterCp = evaluatePositionBalancedCp(fenAfter);
    currentEvalCp = evalAfterCp;
    whiteWinPcts.push(winPctFromCp(evalAfterCp));

    const cpLoss = coachResult?.cpLoss ?? 0;
    const quality: MoveQuality = coachResult?.quality ?? 'good';
    const bestWinPctPov = winPctFromCp(sign * evalBeforeCp);
    const playedWinPctPov = Math.min(bestWinPctPov, winPctFromCp(sign * evalAfterCp));
    const moveAccuracy = computeMoveAccuracy(
      bestWinPctPov,
      playedWinPctPov,
      quality === 'book' || quality === 'brilliant' || quality === 'great' || quality === 'best',
      cpLoss,
      Math.abs(evalBeforeCp),
    );

    if (side === 'w') {
      whiteItems.push({ plyIdx: i, acc: moveAccuracy, isBook: quality === 'book' });
      whiteQualityCounts[quality] += 1;
    } else {
      blackItems.push({ plyIdx: i, acc: moveAccuracy, isBook: quality === 'book' });
      blackQualityCounts[quality] += 1;
    }

    if (cpLoss > maxCpSwing) {
      maxCpSwing = cpLoss;
      keyMomentPly = i + 1;
    }

    const playedUci = moveToUci(move);
    const bestMoveUci = coachResult?.bestMoveUci ?? playedUci;
    const bestMoveSan = coachResult?.bestMoveSan ?? move.san;
    const visualAnnotations = extractMoveVisualAnnotations({
      fenBefore,
      uci: playedUci,
      fenAfter,
      quality,
      bestMoveUci,
      bestMoveSan,
      sacrificedSquare: coachResult?.sacrificedSquare ?? null,
    });

    analyzedMoves.push({
      ply: i + 1,
      moveNumber,
      side,
      san: move.san,
      uci: playedUci,
      fenBefore,
      fenAfter,
      evalBeforeCp,
      evalAfterCp,
      cpLoss,
      quality,
      bestMoveUci,
      bestMoveSan,
      motif: coachResult?.motif ?? 'positional',
      coachSpeechVi:
        coachResult?.coachSpeechVi ?? `Nước ${move.san} giữ thế trận ổn định.`,
      coachSpeechActorVi: coachResult?.coachSpeechActorVi,
      highlightSquares: coachResult?.highlightSquares ?? [move.to],
      coachArrows: visualAnnotations.arrows,
      explainSpeechVi: visualAnnotations.explainSpeechVi,
      winPctBefore: Math.round(winPctFromCp(evalBeforeCp) * 10) / 10,
      winPctAfter: Math.round(winPctFromCp(evalAfterCp) * 10) / 10,
      moveAccuracy,
      sacrificedPiece: coachResult?.sacrificedPiece ?? null,
      sacrificedSquare: coachResult?.sacrificedSquare ?? null,
      netSacrificeCp: coachResult?.netSacrificeCp,
    });

    options?.onProgress?.(i + 1, limitedHistory.length);
  }

  const whiteAccuracy = computeGameAccuracy(whiteWinPcts, whiteItems);
  const blackAccuracy = computeGameAccuracy(whiteWinPcts, blackItems);
  const whiteElo = parseOptionalRating(headers.WhiteElo, headers.White);
  const blackElo = parseOptionalRating(headers.BlackElo, headers.Black);
  const { whiteScore: localWhiteScore, blackScore: localBlackScore } = parsePgnSideOutcomeScores(
    headers.Result,
  );
  const whiteEstimatedElo = estimateGamePerformanceElo(
    whiteAccuracy,
    whiteElo,
    blackElo,
    localWhiteScore,
  );
  const blackEstimatedElo = estimateGamePerformanceElo(
    blackAccuracy,
    blackElo,
    whiteElo,
    localBlackScore,
  );

  return {
    id: `review-${Date.now()}`,
    whiteName: headers.White || 'Quân Trắng',
    blackName: headers.Black || 'Quân Đen',
    whiteElo,
    blackElo,
    result: headers.Result || '*',
    whiteAccuracy,
    blackAccuracy,
    whiteEstimatedElo,
    blackEstimatedElo,
    whiteQualityCounts,
    blackQualityCounts,
    perspectiveSide: options?.perspectiveSide === 'b' ? 'b' : 'w',
    initialFen,
    initialEvalCp,
    engineLabel: 'ChessTutor Tactical Engine',
    moves: analyzedMoves,
    keyMomentPly,
    summaryVi: buildReviewSummaryVi(analyzedMoves, whiteAccuracy, blackAccuracy),
  };
}
