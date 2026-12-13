/**
 * Unified Cloudflare Worker Entrypoint for DuckChess.
 * Serves:
 * - Static SPA + Stockfish 19 WASM via Cloudflare Static Assets (`env.ASSETS`) at $0 unlimited bandwidth
 * - `/api/db/*` via Cloudflare D1 Serverless SQLite (`env.DB`)
 * - `/api/tts` via Edge Vietnamese TTS + Cloudflare Edge Cache
 * - `/api/chess/import` via Chess.com & Lichess PGN/TCN importer
 */

import { resolveChessImportQuery } from '../backend/chessImport.mjs';
import { createCloudflareD1Service } from './d1Service.mjs';
import { handleEdgeTtsRequest } from './edgeTts.mjs';

const MAX_BODY_BYTES = 1_048_576;

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function readRequestJson(request) {
  const contentLen = Number(request.headers.get('content-length') || 0);
  if (contentLen > MAX_BODY_BYTES) {
    throw new Error('Dữ liệu gửi lên vượt quá giới hạn cho phép.');
  }
  const raw = (await request.text()).trim();
  if (!raw) return {};
  if (raw.length > MAX_BODY_BYTES) {
    throw new Error('Dữ liệu gửi lên vượt quá giới hạn cho phép.');
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('Dữ liệu JSON gửi lên không hợp lệ.');
  }
}

function extractBearerToken(request) {
  const auth = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
  return match ? match[1].trim() : null;
}

async function requireAuthenticatedUser(request, db) {
  const token = extractBearerToken(request);
  const user = token ? await db.getUserBySessionToken(token) : null;
  if (!user) {
    const err = new Error('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
    err.statusCode = 401;
    throw err;
  }
  return { token, user };
}

function resolveD1Binding(env) {
  return env?.DB || env?.duckchess_db || null;
}

async function handleD1ApiRequest(request, env, url) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      },
    });
  }

  try {
    const db = createCloudflareD1Service(resolveD1Binding(env));
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method.toUpperCase();

    // 1. POST /api/db/auth/register
    if (method === 'POST' && pathname === '/api/db/auth/register') {
      const body = await readRequestJson(request);
      const { token, user } = await db.registerAccount(body);
      return jsonResponse({ ok: true, token, user });
    }

    // 2. POST /api/db/auth/login
    if (method === 'POST' && pathname === '/api/db/auth/login') {
      const body = await readRequestJson(request);
      const { token, user } = await db.loginAccount(body);
      return jsonResponse({ ok: true, token, user });
    }

    // 3. POST /api/db/auth/oauth
    if (method === 'POST' && pathname === '/api/db/auth/oauth') {
      const body = await readRequestJson(request);
      const { token, user } = await db.oauthOrQuickLogin(body);
      return jsonResponse({ ok: true, token, user });
    }

    // 3b. POST /api/db/auth/sync
    if (method === 'POST' && pathname === '/api/db/auth/sync') {
      const body = await readRequestJson(request);
      const profilePayload =
        body && typeof body.user === 'object' && body.user !== null ? body.user : body;
      const { token, user } = await db.syncLocalUser(profilePayload || {});
      return jsonResponse({ ok: true, token, user });
    }

    // 4. POST /api/db/auth/logout
    if (method === 'POST' && pathname === '/api/db/auth/logout') {
      const token = extractBearerToken(request);
      await db.logoutSession(token);
      return jsonResponse({ ok: true });
    }

    // 5. GET /api/db/me
    if (method === 'GET' && pathname === '/api/db/me') {
      const { user } = await requireAuthenticatedUser(request, db);
      return jsonResponse({ ok: true, user });
    }

    // 6. PUT /api/db/profile
    if (method === 'PUT' && pathname === '/api/db/profile') {
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      const body = await readRequestJson(request);
      const patch =
        body && typeof body.profile === 'object' && body.profile !== null ? body.profile : body;
      const updatedUser = await db.updateUserProfile(authUser.id, patch || {});
      return jsonResponse({ ok: true, user: updatedUser });
    }

    // 7. GET /api/db/matches
    if (method === 'GET' && pathname === '/api/db/matches') {
      const token = extractBearerToken(request);
      const sessionUser = token ? await db.getUserBySessionToken(token) : null;
      const queryUserId = url.searchParams.get('userId')?.trim() || '';
      const targetUserId = queryUserId || sessionUser?.id || '';
      if (!targetUserId) {
        return jsonResponse(
          { ok: false, error: 'Chưa xác định người dùng để tải lịch sử đấu.' },
          401,
        );
      }
      const limit = Number(url.searchParams.get('limit') || 50);
      const matches = await db.listMatches(targetUserId, limit);
      return jsonResponse({ ok: true, matches });
    }

    // 8. POST /api/db/matches
    if (method === 'POST' && pathname === '/api/db/matches') {
      const token = extractBearerToken(request);
      const sessionUser = token ? await db.getUserBySessionToken(token) : null;
      const body = await readRequestJson(request);
      const matchPayload =
        body && typeof body.match === 'object' && body.match !== null ? body.match : body;

      let targetUserId = sessionUser?.id ?? '';
      let issuedToken = null;

      if (!targetUserId && body && typeof body.userProfile === 'object' && body.userProfile?.id) {
        const synced = await db.syncLocalUser(body.userProfile);
        targetUserId = synced.user.id;
        issuedToken = synced.token;
      } else if (!targetUserId && typeof body?.userId === 'string' && body.userId.trim()) {
        const existingUser = await db.getUserById(body.userId.trim());
        if (existingUser) {
          targetUserId = existingUser.id;
        }
      }

      if (!targetUserId) {
        return jsonResponse(
          {
            ok: false,
            error: 'Phiên đăng nhập không hợp lệ hoặc chưa đồng bộ người dùng để lưu ván đấu.',
          },
          401,
        );
      }

      const match = await db.recordMatch(targetUserId, matchPayload || {});
      return jsonResponse({
        ok: true,
        match,
        ...(issuedToken ? { token: issuedToken } : {}),
      });
    }

    // 9. GET /api/db/friends
    if (method === 'GET' && pathname === '/api/db/friends') {
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      const overview = await db.getFriendshipOverview(authUser.id);
      return jsonResponse({ ok: true, overview });
    }

    // 10. GET /api/db/friends/search
    if (method === 'GET' && pathname === '/api/db/friends/search') {
      const token = extractBearerToken(request);
      const sessionUser = token ? await db.getUserBySessionToken(token) : null;
      const q = url.searchParams.get('q') ?? '';
      const results = await db.searchUsers(sessionUser?.id ?? null, q);
      return jsonResponse({ ok: true, results });
    }

    // 11. POST /api/db/friends/request
    if (method === 'POST' && pathname === '/api/db/friends/request') {
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      const body = await readRequestJson(request);
      const result = await db.sendFriendRequest(authUser.id, body?.targetQuery ?? '');
      return jsonResponse({ ok: true, messageVi: result.messageVi, overview: result.overview });
    }

    // 12. POST /api/db/friends/respond
    if (method === 'POST' && pathname === '/api/db/friends/respond') {
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      const body = await readRequestJson(request);
      const result = await db.respondFriendRequest(
        authUser.id,
        body?.targetUserId ?? '',
        body?.action ?? '',
      );
      return jsonResponse({ ok: true, messageVi: result.messageVi, overview: result.overview });
    }

    return jsonResponse(
      { ok: false, error: `Không tìm thấy API endpoint: ${method} ${pathname}` },
      404,
    );
  } catch (err) {
    const status = typeof err?.statusCode === 'number' ? err.statusCode : 400;
    const message = err instanceof Error ? err.message : 'Lỗi xử lý cơ sở dữ liệu Cloudflare D1.';
    return jsonResponse({ ok: false, error: message }, status);
  }
}

async function handleEdgeChessImport(request, url) {
  try {
    let query = '';
    let knownUsernames = [];
    if (request.method === 'GET') {
      query = url.searchParams.get('q') || '';
      const rawKnown = url.searchParams.get('knownUsernames') || '';
      if (rawKnown) {
        knownUsernames = rawKnown
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }
    } else if (request.method === 'POST') {
      const body = await readRequestJson(request);
      query = body.query || body.q || '';
      if (Array.isArray(body.knownUsernames)) {
        knownUsernames = body.knownUsernames.filter((x) => typeof x === 'string');
      }
    }

    const payload = await resolveChessImportQuery(query, { knownUsernames });
    return jsonResponse(payload, 200);
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.name === 'AbortError'
          ? 'Kết nối tới máy chủ cờ vua quá thời gian. Vui lòng thử lại.'
          : err.message
        : 'Không thể tải ván đấu lúc này.';
    return jsonResponse({ ok: false, error: msg }, 400);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/healthz') {
      return jsonResponse({
        ok: true,
        service: 'duckchess',
        runtime: 'cloudflare-workers',
        d1Bound: Boolean(resolveD1Binding(env)),
      });
    }

    if (url.pathname.startsWith('/api/db/')) {
      return handleD1ApiRequest(request, env, url);
    }

    if (request.method === 'GET' && url.pathname.startsWith('/api/tts')) {
      return handleEdgeTtsRequest(request, ctx);
    }

    if (
      (request.method === 'GET' || request.method === 'POST') &&
      url.pathname.startsWith('/api/chess/import')
    ) {
      return handleEdgeChessImport(request, url);
    }

    if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
      return env.ASSETS.fetch(request);
    }

    return jsonResponse({ ok: false, error: 'Not Found' }, 404);
  },
};
