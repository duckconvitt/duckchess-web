import { Chess } from 'chess.js';

const USER_AGENT = 'ChessTutorAcademy/3.6 (+http://localhost:5173)';

// Verified Chess.com TCN alphabet (index 65 MUST include `~` for straight Queen promotions!)
const TCN_CHARS =
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?{~}(^)[_]@#$,./&-*++=';
const PROMO_PIECES = ['q', 'n', 'r', 'b'];
const TCN_CASTLE_MAP = {
  e1h1: 'g1',
  e1a1: 'c1',
  e8h8: 'g8',
  e8a8: 'c8',
};

const CHESSCOM_GAME_URL_RE =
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

function tcnIndexToSquare(n) {
  if (n < 0 || n > 63) return null;
  const file = String.fromCharCode(97 + (n % 8));
  const rank = String((n >> 3) + 1);
  return `${file}${rank}`;
}

export function decodeChessComTcnToPgn(moveList, pgnHeaders = {}, initialFen) {
  const startFen =
    initialFen && initialFen !== 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
      ? initialFen
      : pgnHeaders.FEN &&
          pgnHeaders.FEN !== 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
        ? pgnHeaders.FEN
        : undefined;

  const chess = startFen ? new Chess(startFen) : new Chess();

  for (const [k, v] of Object.entries(pgnHeaders)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      if (k === 'SetUp' || k === 'FEN') {
        if (!startFen) continue;
      }
      chess.header(k, String(v));
    }
  }

  for (let i = 0; i + 1 < moveList.length; i += 2) {
    const c1 = TCN_CHARS.indexOf(moveList[i]);
    const c2 = TCN_CHARS.indexOf(moveList[i + 1]);
    if (c1 < 0 || c2 < 0) break;

    const from = tcnIndexToSquare(c1);
    if (!from) break;

    if (c2 > 63) {
      const promotion = PROMO_PIECES[Math.floor((c2 - 64) / 3)] || 'q';
      const promoRankOffset = (c1 >= 48 ? 7 : 0) * 8;
      const toIdx = promoRankOffset + (c1 % 8) + ((c2 - 64) % 3) - 1;
      const to = tcnIndexToSquare(toIdx);
      if (!to) break;
      chess.move({ from, to, promotion });
    } else {
      let to = tcnIndexToSquare(c2);
      if (!to) break;
      const piece = chess.get(from);
      if (piece && piece.type === 'k' && TCN_CASTLE_MAP[from + to]) {
        to = TCN_CASTLE_MAP[from + to];
      }
      chess.move({ from, to });
    }
  }

  return chess.pgn();
}

function sanitizeBackendPgn(rawPgn) {
  const normalized = String(rawPgn || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const headerLines = [];
  const bodyLines = [];
  let inHeaders = true;
  for (const line of lines) {
    const t = line.trim();
    if (inHeaders && /^\[[A-Za-z0-9_]+\s+"[^"]*"\]$/.test(t)) {
      headerLines.push(t);
    } else if (inHeaders && t === '') {
      if (headerLines.length > 0) inHeaders = false;
    } else {
      inHeaders = false;
      bodyLines.push(line);
    }
  }
  let body = bodyLines.join('\n').replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
  for (let pass = 0; pass < 4; pass += 1) {
    const next = body.replace(/\(\s*\d+\.[^()]*\)/g, ' ');
    if (next === body) break;
    body = next;
  }
  body = body.replace(/\$\d+/g, ' ').replace(/(\S\s+)\d+\.\.\.\s*/g, '$1').replace(/[ \t]+/g, ' ').trim();
  return headerLines.length > 0 ? `${headerLines.join('\n')}\n\n${body}` : body;
}

function loadPgnResilient(rawPgn) {
  const parsed = new Chess();
  try {
    parsed.loadPgn(rawPgn);
    return parsed;
  } catch {
    const retry = new Chess();
    retry.loadPgn(sanitizeBackendPgn(rawPgn));
    return retry;
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      headers: {
        'User-Agent': USER_AGENT,
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function extractQueryUsername(rawUrl) {
  try {
    const normalized = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
    const u = new URL(normalized);
    return u.searchParams.get('username')?.trim() || null;
  } catch {
    return null;
  }
}

function cleanHandleToken(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/\([^)]*\)/g, '')
    .replace(/^@+/, '')
    .trim()
    .toLowerCase();
}

/**
 * Matches exact handle first, then >= 4-char alphanumeric prefix against White/Black usernames.
 */
export function matchKnownSideWithHandle(whiteUsername, blackUsername, candidates) {
  const w = cleanHandleToken(whiteUsername);
  const b = cleanHandleToken(blackUsername);
  if ((!w && !b) || !Array.isArray(candidates) || candidates.length === 0) return null;

  const cleaned = candidates
    .map((c) => cleanHandleToken(c))
    .filter((c) => c.length >= 2 && c !== 'khách' && c !== 'guest' && c !== 'bạn');

  for (const cand of cleaned) {
    if (b && b === cand && w !== cand) return { side: 'b', matchedPlayerUsername: blackUsername };
    if (w && w === cand && b !== cand) return { side: 'w', matchedPlayerUsername: whiteUsername };
  }

  for (const cand of cleaned) {
    const alnum = cand.replace(/[^a-z0-9_-]/g, '');
    if (alnum.length < 4) continue;
    const matchW = Boolean(w && (w.startsWith(alnum) || alnum.startsWith(w)));
    const matchB = Boolean(b && (b.startsWith(alnum) || alnum.startsWith(b)));
    if (matchB && !matchW) return { side: 'b', matchedPlayerUsername: blackUsername };
    if (matchW && !matchB) return { side: 'w', matchedPlayerUsername: whiteUsername };
  }

  return null;
}

function detectPerspectiveSide(whiteUsername, blackUsername, targetUsername) {
  const m = matchKnownSideWithHandle(whiteUsername, blackUsername, targetUsername ? [targetUsername] : []);
  return m ? m.side : null;
}

async function fetchChessComSingleGameById(gameId, preferredKind, hintUsername, knownUsernames = []) {
  const kindsToTry = preferredKind
    ? [preferredKind.toLowerCase(), preferredKind.toLowerCase() === 'live' ? 'daily' : 'live']
    : ['live', 'daily'];

  for (const kind of kindsToTry) {
    const callbackUrl = `https://www.chess.com/callback/${kind}/game/${encodeURIComponent(gameId)}`;
    const res = await fetchWithTimeout(callbackUrl, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) continue;

    const data = await res.json();
    const game = data?.game;
    if (!game || typeof game.moveList !== 'string' || game.moveList.length < 2) {
      throw new Error('Ván đấu này chưa có nước đi nào để phân tích.');
    }

    const headers = game.pgnHeaders || {};
    const whiteUsername =
      headers.White ||
      (data?.players?.bottom?.color === 'white'
        ? data.players.bottom.username
        : data?.players?.top?.username) ||
      'White';
    const blackUsername =
      headers.Black ||
      (data?.players?.bottom?.color === 'black'
        ? data.players.bottom.username
        : data?.players?.top?.username) ||
      'Black';
    const whiteRating =
      Number(headers.WhiteElo) ||
      (data?.players?.bottom?.color === 'white'
        ? Number(data.players.bottom.rating)
        : Number(data?.players?.top?.rating)) ||
      800;
    const blackRating =
      Number(headers.BlackElo) ||
      (data?.players?.bottom?.color === 'black'
        ? Number(data.players.bottom.rating)
        : Number(data?.players?.top?.rating)) ||
      800;

    const pgn = decodeChessComTcnToPgn(game.moveList, headers, game.initialSetup);
    const candidatePool = [
      ...(hintUsername ? [hintUsername] : []),
      ...(Array.isArray(knownUsernames) ? knownUsernames : []),
    ];
    const matched = matchKnownSideWithHandle(whiteUsername, blackUsername, candidatePool);
    const perspectiveSide =
      matched?.side || (data?.players?.bottom?.color === 'black' ? 'b' : 'w');

    const resultStr = headers.Result || '*';
    const gameUrl = `https://www.chess.com/game/${kind}/${gameId}`;

    return {
      ok: true,
      mode: 'single_game',
      source: 'chesscom',
      matchedPlayerUsername: matched?.matchedPlayerUsername,
      perspectiveSide,
      pgn,
      games: [
        {
          url: gameUrl,
          pgn,
          whiteUsername,
          blackUsername,
          whiteRating,
          blackRating,
          timeClass: kind === 'daily' ? 'daily' : 'live',
          endTime: Math.floor(Date.now() / 1000),
          resultLabel: resultStr,
          perspectiveSide,
          source: 'chesscom',
        },
      ],
    };
  }

  throw new Error(
    `Không tìm thấy ván đấu Chess.com #${gameId}. Vui lòng kiểm tra lại đường link chia sẻ.`,
  );
}

async function fetchLichessSingleGameById(id8, urlColorHint, knownUsernames = []) {
  const exportUrl = `https://lichess.org/game/export/${encodeURIComponent(id8)}?clocks=false&evals=false`;
  const res = await fetchWithTimeout(exportUrl, {
    headers: { Accept: 'application/x-chess-pgn, text/plain' },
  });
  if (res.status === 404) {
    throw new Error(`Không tìm thấy ván đấu Lichess "${id8}".`);
  }
  if (!res.ok) {
    throw new Error('Không thể tải ván đấu từ Lichess lúc này.');
  }
  const pgn = (await res.text()).trim();
  const parsed = loadPgnResilient(pgn);
  const h = parsed.header();
  const whiteUsername = h.White || 'White';
  const blackUsername = h.Black || 'Black';
  const matched = matchKnownSideWithHandle(whiteUsername, blackUsername, knownUsernames);
  const perspectiveSide =
    urlColorHint === 'black'
      ? 'b'
      : urlColorHint === 'white'
        ? 'w'
        : matched?.side || 'w';

  return {
    ok: true,
    mode: 'single_game',
    source: 'lichess',
    matchedPlayerUsername: matched?.matchedPlayerUsername,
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

async function fetchRecentChessComGamesByUsername(rawUsername) {
  const clean = rawUsername.trim().toLowerCase();
  const archivesRes = await fetchWithTimeout(
    `https://api.chess.com/pub/player/${encodeURIComponent(clean)}/games/archives`,
    { headers: { Accept: 'application/json' } },
  );
  if (archivesRes.status === 404) {
    throw new Error(`Không tìm thấy tài khoản "${rawUsername}" trên Chess.com.`);
  }
  if (!archivesRes.ok) {
    throw new Error('Máy chủ Chess.com đang bận. Vui lòng thử lại sau giây lát.');
  }

  const archivesJson = await archivesRes.json();
  const archives = archivesJson?.archives || [];
  if (archives.length === 0) {
    throw new Error(`Tài khoản "${rawUsername}" chưa có ván đấu công khai nào trên Chess.com.`);
  }

  const recentArchives = archives.slice(-2).reverse();
  const collected = [];
  for (const archiveUrl of recentArchives) {
    if (collected.length >= 10) break;
    const gRes = await fetchWithTimeout(archiveUrl, {
      headers: { Accept: 'application/json' },
    });
    if (!gRes.ok) continue;
    const gJson = await gRes.json();
    const list = (gJson?.games || []).filter((g) => Boolean(g.pgn)).reverse();
    for (const g of list) {
      if (collected.length >= 10) break;
      const whiteUsername = g.white?.username || 'White';
      const blackUsername = g.black?.username || 'Black';
      const perspectiveSide = detectPerspectiveSide(whiteUsername, blackUsername, clean) || 'w';
      collected.push({
        url: g.url || '',
        pgn: g.pgn || '',
        whiteUsername,
        blackUsername,
        whiteRating: g.white?.rating || 800,
        blackRating: g.black?.rating || 800,
        timeClass: g.time_class || 'rapid',
        endTime: g.end_time || 0,
        resultLabel: `${g.white?.result || '?'} - ${g.black?.result || '?'}`,
        perspectiveSide,
        source: 'chesscom',
      });
    }
  }

  if (collected.length === 0) {
    throw new Error(`Không tìm thấy ván đấu hợp lệ nào của "${rawUsername}".`);
  }

  return {
    ok: true,
    mode: 'user_games',
    source: 'chesscom',
    username: rawUsername.trim(),
    matchedPlayerUsername: rawUsername.trim(),
    perspectiveSide: collected[0].perspectiveSide || 'w',
    pgn: collected[0].pgn,
    games: collected,
  };
}

async function fetchRecentLichessGamesByUsername(rawUsername) {
  const clean = rawUsername.trim();
  const res = await fetchWithTimeout(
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

  const games = [];
  for (const chunk of chunks.slice(0, 10)) {
    try {
      const parsed = loadPgnResilient(chunk);
      const h = parsed.header();
      const whiteUsername = h.White || 'White';
      const blackUsername = h.Black || 'Black';
      const perspectiveSide = detectPerspectiveSide(whiteUsername, blackUsername, clean) || 'w';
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
      // Skip malformed variant PGN
    }
  }

  if (games.length === 0) {
    throw new Error(`Không đọc được ván cờ tiêu chuẩn nào của "${clean}" trên Lichess.`);
  }

  return {
    ok: true,
    mode: 'user_games',
    source: 'lichess',
    username: clean,
    matchedPlayerUsername: clean,
    perspectiveSide: games[0].perspectiveSide || 'w',
    pgn: games[0].pgn,
    games,
  };
}

export async function resolveChessImportQuery(rawQuery, options = {}) {
  const q = String(rawQuery || '').trim();
  const knownUsernames = Array.isArray(options?.knownUsernames) ? options.knownUsernames : [];

  if (!q) {
    throw new Error(
      'Vui lòng dán link ván đấu Chess.com / Lichess, nhập Username (VD: vit_ngao_nghe) hoặc dán mã PGN.',
    );
  }

  // 1. Chess.com Live / Daily / Analysis Game Share URL
  const ccGameMatch = CHESSCOM_GAME_URL_RE.exec(q);
  if (ccGameMatch) {
    const kind = ccGameMatch[1] || ccGameMatch[2] || '';
    const gameId = ccGameMatch[3];
    const hintUser = extractQueryUsername(q);
    return fetchChessComSingleGameById(gameId, kind, hintUser, knownUsernames);
  }

  // 2. Chess.com Member Profile URL
  const ccMemberMatch = CHESSCOM_MEMBER_URL_RE.exec(q);
  if (ccMemberMatch) {
    return fetchRecentChessComGamesByUsername(ccMemberMatch[1]);
  }

  // 3. Lichess User Profile URL
  const liUserMatch = LICHESS_USER_URL_RE.exec(q);
  if (liUserMatch) {
    return fetchRecentLichessGamesByUsername(liUserMatch[1]);
  }

  // 4. Lichess Game Share URL
  const liGameMatch = LICHESS_GAME_URL_RE.exec(q);
  if (liGameMatch && q.toLowerCase().includes('lichess.org')) {
    return fetchLichessSingleGameById(liGameMatch[1], liGameMatch[2]?.toLowerCase(), knownUsernames);
  }

  // 5. Raw PGN pasted directly into the smart import input
  if (RAW_PGN_RE.test(q)) {
    let parsed;
    try {
      parsed = loadPgnResilient(q);
    } catch {
      throw new Error('Mã PGN không hợp lệ. Vui lòng kiểm tra lại.');
    }
    const h = parsed.header();
    const whiteUsername = h.White || 'Trắng';
    const blackUsername = h.Black || 'Đen';
    const matched = matchKnownSideWithHandle(whiteUsername, blackUsername, knownUsernames);
    const perspectiveSide = matched?.side || 'w';
    return {
      ok: true,
      mode: 'single_game',
      source: 'pgn',
      matchedPlayerUsername: matched?.matchedPlayerUsername,
      perspectiveSide,
      pgn: q,
      games: [
        {
          url: h.Site || '',
          pgn: q,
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

  // 6. Bare Username (strip leading @ if typed like @vit_ngao_nghe)
  const cleanUser = q.replace(/^@/, '').trim();
  if (BARE_USERNAME_RE.test(cleanUser)) {
    return fetchRecentChessComGamesByUsername(cleanUser);
  }

  throw new Error(
    'Định dạng chưa nhận diện được. Hãy dán link ván đấu Chess.com (chess.com/game/live/...), link Lichess, hoặc nhập Username Chess.com.',
  );
}

import {
  enforceMemoryRateLimit,
  extractClientIp,
  SECURITY_HEADERS,
  toSafePublicErrorMessage,
} from '../cloudflare/securityGuard.mjs';

const MAX_CHESS_IMPORT_BODY_BYTES = 36_864; // 36 KB strict cap

export async function handleChessImportHttpRequest(req, res) {
  try {
    const clientIp = extractClientIp(
      (h) => req.headers?.[h.toLowerCase()] ?? req.headers?.[h],
      req.socket?.remoteAddress || '127.0.0.1',
      { trustProxy: process.env.TRUST_PROXY === '1' },
    );
    enforceMemoryRateLimit(`node_chess_import:${clientIp}`, 15, 60_000);

    let query = '';
    let knownUsernames = [];
    if (req.method === 'GET') {
      const parsedUrl = new URL(req.url || '/', 'http://localhost');
      query = (parsedUrl.searchParams.get('q') || '').slice(0, 32_000);
      const rawKnown = (parsedUrl.searchParams.get('knownUsernames') || '').slice(0, 512);
      if (rawKnown) {
        knownUsernames = rawKnown
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 8);
      }
    } else if (req.method === 'POST') {
      const chunks = [];
      let totalBytes = 0;
      for await (const chunk of req) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
        totalBytes += buf.length;
        if (totalBytes > MAX_CHESS_IMPORT_BODY_BYTES) {
          const err = new Error('Dữ liệu biên bản ván đấu vượt quá giới hạn 36KB cho phép.');
          err.statusCode = 413;
          throw err;
        }
        chunks.push(buf);
      }
      const bodyStr = Buffer.concat(chunks).toString('utf8').trim();
      const json = bodyStr ? JSON.parse(bodyStr) : {};
      query = String(json.query || json.q || '').slice(0, 32_000);
      if (Array.isArray(json.knownUsernames)) {
        knownUsernames = json.knownUsernames.filter((x) => typeof x === 'string').slice(0, 8);
      }
    }

    const payload = await resolveChessImportQuery(query, { knownUsernames });
    res.statusCode = 200;
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
      res.setHeader(k, v);
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(payload));
  } catch (err) {
    const status = typeof err?.statusCode === 'number' ? err.statusCode : 400;
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
      res.setHeader(k, v);
    }
    if (status === 429 && err?.retryAfterSec) {
      res.setHeader('Retry-After', String(err.retryAfterSec));
    }
    const msg =
      err instanceof Error
        ? err.name === 'AbortError'
          ? 'Kết nối tới máy chủ cờ vua quá thời gian. Vui lòng thử lại.'
          : toSafePublicErrorMessage(err, 'Không thể tải ván đấu lúc này.')
        : 'Không thể tải ván đấu lúc này.';
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: false, error: msg }));
  }
}
