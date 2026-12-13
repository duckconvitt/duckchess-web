import { getDefaultDatabase } from './duckchessDb.mjs';

const MAX_BODY_BYTES = 1_048_576; // 1 MB

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
    totalBytes += buf.length;
    if (totalBytes > MAX_BODY_BYTES) {
      throw new Error('Dữ liệu gửi lên vượt quá giới hạn cho phép.');
    }
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('Dữ liệu JSON gửi lên không hợp lệ.');
  }
}

function extractBearerToken(req) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match ? match[1].trim() : null;
}

function requireAuthenticatedUser(req, db) {
  const token = extractBearerToken(req);
  const user = token ? db.getUserBySessionToken(token) : null;
  if (!user) {
    const err = new Error('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
    err.statusCode = 401;
    throw err;
  }
  return { token, user };
}

export async function handleDbApiHttpRequest(req, res, customDb) {
  const db = customDb || getDefaultDatabase();

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.end();
    return;
  }

  try {
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';
    const method = (req.method || 'GET').toUpperCase();

    // 1. POST /api/db/auth/register
    if (method === 'POST' && pathname === '/api/db/auth/register') {
      const body = await readJsonBody(req);
      const { token, user } = db.registerAccount(body);
      sendJson(res, 200, { ok: true, token, user });
      return;
    }

    // 2. POST /api/db/auth/login
    if (method === 'POST' && pathname === '/api/db/auth/login') {
      const body = await readJsonBody(req);
      const { token, user } = db.loginAccount(body);
      sendJson(res, 200, { ok: true, token, user });
      return;
    }

    // 3. POST /api/db/auth/oauth
    if (method === 'POST' && pathname === '/api/db/auth/oauth') {
      const body = await readJsonBody(req);
      const { token, user } = db.oauthOrQuickLogin(body);
      sendJson(res, 200, { ok: true, token, user });
      return;
    }

    // 3b. POST /api/db/auth/sync (auto-bridge existing browser localStorage profile into SQLite session)
    if (method === 'POST' && pathname === '/api/db/auth/sync') {
      const body = await readJsonBody(req);
      const profilePayload =
        body && typeof body.user === 'object' && body.user !== null ? body.user : body;
      const { token, user } = db.syncLocalUser(profilePayload || {});
      sendJson(res, 200, { ok: true, token, user });
      return;
    }

    // 4. POST /api/db/auth/logout
    if (method === 'POST' && pathname === '/api/db/auth/logout') {
      const token = extractBearerToken(req);
      db.logoutSession(token);
      sendJson(res, 200, { ok: true });
      return;
    }

    // 5. GET /api/db/me
    if (method === 'GET' && pathname === '/api/db/me') {
      const { user } = requireAuthenticatedUser(req, db);
      sendJson(res, 200, { ok: true, user });
      return;
    }

    // 6. PUT /api/db/profile
    if (method === 'PUT' && pathname === '/api/db/profile') {
      const { user: authUser } = requireAuthenticatedUser(req, db);
      const body = await readJsonBody(req);
      const patch = body && typeof body.profile === 'object' && body.profile !== null ? body.profile : body;
      const updatedUser = db.updateUserProfile(authUser.id, patch || {});
      sendJson(res, 200, { ok: true, user: updatedUser });
      return;
    }

    // 7. GET /api/db/matches
    if (method === 'GET' && pathname === '/api/db/matches') {
      const token = extractBearerToken(req);
      const sessionUser = token ? db.getUserBySessionToken(token) : null;
      const queryUserId = parsedUrl.searchParams.get('userId')?.trim() || '';
      const targetUserId = queryUserId || sessionUser?.id || '';
      if (!targetUserId) {
        sendJson(res, 401, { ok: false, error: 'Chưa xác định người dùng để tải lịch sử đấu.' });
        return;
      }
      const limit = Number(parsedUrl.searchParams.get('limit') || 50);
      const matches = db.listMatches(targetUserId, limit);
      sendJson(res, 200, { ok: true, matches });
      return;
    }

    // 8. POST /api/db/matches
    if (method === 'POST' && pathname === '/api/db/matches') {
      const token = extractBearerToken(req);
      const sessionUser = token ? db.getUserBySessionToken(token) : null;
      const body = await readJsonBody(req);
      const matchPayload =
        body && typeof body.match === 'object' && body.match !== null ? body.match : body;

      let targetUserId = sessionUser?.id ?? '';
      let issuedToken = null;

      if (!targetUserId && body && typeof body.userProfile === 'object' && body.userProfile?.id) {
        const synced = db.syncLocalUser(body.userProfile);
        targetUserId = synced.user.id;
        issuedToken = synced.token;
      } else if (!targetUserId && typeof body?.userId === 'string' && body.userId.trim()) {
        const existingUser = db.getUserById(body.userId.trim());
        if (existingUser) {
          targetUserId = existingUser.id;
        }
      }

      if (!targetUserId) {
        sendJson(res, 401, {
          ok: false,
          error: 'Phiên đăng nhập không hợp lệ hoặc chưa đồng bộ người dùng để lưu ván đấu.',
        });
        return;
      }

      const match = db.recordMatch(targetUserId, matchPayload || {});
      sendJson(res, 200, {
        ok: true,
        match,
        ...(issuedToken ? { token: issuedToken } : {}),
      });
      return;
    }

    // 9. GET /api/db/friends
    if (method === 'GET' && pathname === '/api/db/friends') {
      const { user: authUser } = requireAuthenticatedUser(req, db);
      const overview = db.getFriendshipOverview(authUser.id);
      sendJson(res, 200, { ok: true, overview });
      return;
    }

    // 10. GET /api/db/friends/search
    if (method === 'GET' && pathname === '/api/db/friends/search') {
      const token = extractBearerToken(req);
      const sessionUser = token ? db.getUserBySessionToken(token) : null;
      const q = parsedUrl.searchParams.get('q') ?? '';
      const results = db.searchUsers(sessionUser?.id ?? null, q);
      sendJson(res, 200, { ok: true, results });
      return;
    }

    // 11. POST /api/db/friends/request
    if (method === 'POST' && pathname === '/api/db/friends/request') {
      const { user: authUser } = requireAuthenticatedUser(req, db);
      const body = await readJsonBody(req);
      const result = db.sendFriendRequest(authUser.id, body?.targetQuery ?? '');
      sendJson(res, 200, { ok: true, messageVi: result.messageVi, overview: result.overview });
      return;
    }

    // 12. POST /api/db/friends/respond
    if (method === 'POST' && pathname === '/api/db/friends/respond') {
      const { user: authUser } = requireAuthenticatedUser(req, db);
      const body = await readJsonBody(req);
      const result = db.respondFriendRequest(authUser.id, body?.targetUserId ?? '', body?.action ?? '');
      sendJson(res, 200, { ok: true, messageVi: result.messageVi, overview: result.overview });
      return;
    }

    sendJson(res, 404, { ok: false, error: `Không tìm thấy API endpoint: ${method} ${pathname}` });
  } catch (err) {
    const statusCode =
      typeof err?.statusCode === 'number' ? err.statusCode : 400;
    const message =
      err instanceof Error ? err.message : 'Lỗi xử lý cơ sở dữ liệu máy chủ.';
    sendJson(res, statusCode, { ok: false, error: message });
  }
}
