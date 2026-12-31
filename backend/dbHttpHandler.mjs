import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertCsrfSafeMutation,
  buildClearAllVoiceGrantCookies,
  buildSessionSetCookieHeader,
  buildVoiceGrantSetCookieHeader,
  enforceMemoryRateLimit,
  extractClientIp,
  extractSessionTokenFromHeaders,
  hashClientIdentifier,
  isHttpsRequest,
  SECURITY_HEADERS,
  toSafePublicErrorMessage,
} from '../cloudflare/securityGuard.mjs';
import {
  issueInternalVoiceGrant,
  VOICE_GRANT_DEFAULT_TTL_SEC,
} from '../cloudflare/mahiruPack.mjs';
import { verifySepayWebhookAuthHeader } from '../cloudflare/sepayHelper.mjs';
import {
  evaluatePracticePuzzleStep,
  resolvePuzzleRunHmacSecret,
} from '../cloudflare/puzzleLeaderboardHelper.mjs';
import { getDefaultDatabase } from './duckchessDb.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEV_VARS_PATH = path.resolve(__dirname, '..', '.dev.vars');
const DEFAULT_MAX_BODY_BYTES = 49_152; // 48 KB strict JSON cap

function loadNodeRuntimeEnv() {
  const out = {
    VOICE_GRANT_HMAC_SECRET: process.env.VOICE_GRANT_HMAC_SECRET?.trim() || '',
    SEPAY_WEBHOOK_API_KEY: process.env.SEPAY_WEBHOOK_API_KEY?.trim() || '',
    SEPAY_BANK_CODE: process.env.SEPAY_BANK_CODE?.trim() || '',
    SEPAY_ACCOUNT_NUMBER: process.env.SEPAY_ACCOUNT_NUMBER?.trim() || '',
    SEPAY_ACCOUNT_HOLDER: process.env.SEPAY_ACCOUNT_HOLDER?.trim() || '',
  };
  if (fs.existsSync(DEV_VARS_PATH)) {
    try {
      const content = fs.readFileSync(DEV_VARS_PATH, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        for (const key of Object.keys(out)) {
          if (!out[key] && trimmed.startsWith(`${key}=`)) {
            out[key] = trimmed
              .slice(key.length + 1)
              .trim()
              .replace(/^["']|["']$/g, '');
          }
        }
      }
    } catch {
      // ignore
    }
  }
  return out;
}

function getNodeHeader(req, name) {
  const headers = req.headers;
  if (!headers || typeof headers !== 'object') return '';
  const lower = name.toLowerCase();
  let val = headers[lower];
  if (val === undefined) {
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() === lower) {
        val = v;
        break;
      }
    }
  }
  if (Array.isArray(val)) return val.join('; ');
  return typeof val === 'string' ? val : '';
}

function sendJson(res, statusCode, payload, extraHeaders = {}, setCookies = []) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    res.setHeader(k, v);
  }
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  if (setCookies.length === 1) {
    res.setHeader('Set-Cookie', setCookies[0]);
  } else if (setCookies.length > 1) {
    res.setHeader('Set-Cookie', setCookies);
  }
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req, maxBytes = DEFAULT_MAX_BODY_BYTES) {
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk)
      ? chunk
      : chunk instanceof Uint8Array
        ? Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength)
        : Buffer.from(String(chunk), 'utf8');
    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      const err = new Error('Dữ liệu gửi lên vượt quá giới hạn cho phép.');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Invalid JSON root');
    }
    return parsed;
  } catch {
    throw new Error('Dữ liệu JSON gửi lên không hợp lệ.');
  }
}

function extractSessionToken(req) {
  return extractSessionTokenFromHeaders((h) => getNodeHeader(req, h)).token;
}

function requireAuthenticatedUser(req, db) {
  const token = extractSessionToken(req);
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
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-DuckChess-Client');
    res.end();
    return;
  }

  try {
    const hostHdr = getNodeHeader(req, 'host') || 'localhost';
    const isSecure = isHttpsRequest('', (h) => getNodeHeader(req, h));
    const safeReqUrl = String(req.url || '/').replace(/^[\\/]+/, '/');
    const fullUrlStr = `${isSecure ? 'https' : 'http'}://${hostHdr}${safeReqUrl}`;
    const parsedUrl = new URL(fullUrlStr);
    const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';
    const method = (req.method || 'GET').toUpperCase();

    assertCsrfSafeMutation(method, fullUrlStr, (h) => getNodeHeader(req, h));

    // NEVER trust spoofed CF-Connecting-IP on direct Node.js socket unless TRUST_PROXY=1
    const clientIp = extractClientIp(
      (h) => getNodeHeader(req, h),
      req.socket?.remoteAddress || '127.0.0.1',
      { trustProxy: process.env.TRUST_PROXY === '1' },
    );

    // 1. POST /api/db/auth/register
    if (method === 'POST' && pathname === '/api/db/auth/register') {
      enforceMemoryRateLimit(`node_auth_create:${clientIp}`, 10, 10 * 60_000);
      const ipHash = await hashClientIdentifier(clientIp);
      const body = await readJsonBody(req, 8192);
      const { token, user } = db.enforceDailyPasswordAccountQuota(ipHash, () =>
        db.registerAccount(body),
      );
      sendJson(res, 200, { ok: true, token, user }, {}, [
        buildSessionSetCookieHeader(token, isSecure),
      ]);
      return;
    }

    // 2. POST /api/db/auth/login
    if (method === 'POST' && pathname === '/api/db/auth/login') {
      enforceMemoryRateLimit(`node_auth_login:${clientIp}`, 10, 60_000);
      const body = await readJsonBody(req, 4096);
      const acctKey = String(body?.identifier || '')
        .trim()
        .replace(/^[@#]+/, '')
        .trim()
        .toLowerCase()
        .slice(0, 48);
      if (acctKey) {
        enforceMemoryRateLimit(`node_auth_login_acct:${acctKey}`, 6, 60_000);
      }
      const { token, user } = db.loginAccount(body);
      sendJson(res, 200, { ok: true, token, user }, {}, [
        buildSessionSetCookieHeader(token, isSecure),
      ]);
      return;
    }

    // 3. POST /api/db/auth/oauth
    if (method === 'POST' && pathname === '/api/db/auth/oauth') {
      enforceMemoryRateLimit(`node_auth_create:${clientIp}`, 5, 10 * 60_000);
      const body = await readJsonBody(req, 8192);
      const { token, user } = db.oauthOrQuickLogin(body);
      sendJson(res, 200, { ok: true, token, user }, {}, [
        buildSessionSetCookieHeader(token, isSecure),
      ]);
      return;
    }

    // 3b. POST /api/db/auth/sync
    if (method === 'POST' && pathname === '/api/db/auth/sync') {
      enforceMemoryRateLimit(`node_auth_create:${clientIp}`, 5, 10 * 60_000);
      const tokenIn = extractSessionToken(req);
      const sessionUser = tokenIn ? db.getUserBySessionToken(tokenIn) : null;
      const body = await readJsonBody(req, 16_384);
      const profilePayload =
        body && typeof body.user === 'object' && body.user !== null ? body.user : body;
      const { token, user } = db.syncLocalUser(profilePayload || {}, sessionUser?.id ?? null);
      sendJson(
        res,
        200,
        { ok: true, ...(token ? { token } : {}), user },
        {},
        token ? [buildSessionSetCookieHeader(token, isSecure)] : [],
      );
      return;
    }

    // 4. POST /api/db/auth/logout
    if (method === 'POST' && pathname === '/api/db/auth/logout') {
      enforceMemoryRateLimit(`node_auth_logout:${clientIp}`, 20, 60_000);
      const token = extractSessionToken(req);
      db.logoutSession(token);
      sendJson(res, 200, { ok: true }, {}, [
        buildSessionSetCookieHeader(null, isSecure),
        ...buildClearAllVoiceGrantCookies(isSecure),
      ]);
      return;
    }

    // 4b. POST /api/db/auth/password
    if (method === 'POST' && pathname === '/api/db/auth/password') {
      enforceMemoryRateLimit(`node_auth_pwd:${clientIp}`, 5, 15 * 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      const ipHash = await hashClientIdentifier(clientIp);
      const body = await readJsonBody(req, 4096);
      const isPasswordUpgrade = authUser.provider !== 'password';
      const result = isPasswordUpgrade
        ? db.enforceDailyPasswordAccountQuota(ipHash, () =>
            db.changePassword(authUser.id, body),
          )
        : db.changePassword(authUser.id, body);
      sendJson(
        res,
        200,
        {
          ok: true,
          token: result.token,
          user: result.user,
          revokedAllOldSessions: true,
          messageVi: 'Đã cập nhật mật khẩu và thu hồi toàn bộ các phiên đăng nhập cũ thành công!',
        },
        {},
        [buildSessionSetCookieHeader(result.token, isSecure)],
      );
      return;
    }

    // 4c. POST /api/db/auth/revoke-sessions
    if (method === 'POST' && pathname === '/api/db/auth/revoke-sessions') {
      enforceMemoryRateLimit(`node_auth_revoke:${clientIp}`, 5, 10 * 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      const body = await readJsonBody(req, 2048);
      const rotateCurrent = body?.keepCurrent !== false;
      const out = db.revokeAllSessions(authUser.id, { rotateCurrent });
      sendJson(
        res,
        200,
        {
          ok: true,
          ...(out.token ? { token: out.token } : {}),
          messageVi: rotateCurrent
            ? 'Đã đăng xuất khỏi toàn bộ các thiết bị khác thành công!'
            : 'Đã thu hồi toàn bộ phiên đăng nhập trên mọi thiết bị.',
        },
        {},
        out.token
          ? [buildSessionSetCookieHeader(out.token, isSecure)]
          : [
              buildSessionSetCookieHeader(null, isSecure),
              ...buildClearAllVoiceGrantCookies(isSecure),
            ],
      );
      return;
    }

    // 5. GET /api/db/me
    if (method === 'GET' && pathname === '/api/db/me') {
      enforceMemoryRateLimit(`node_db_read:${clientIp}`, 90, 60_000);
      const { user } = requireAuthenticatedUser(req, db);
      sendJson(res, 200, { ok: true, user });
      return;
    }

    // 6. PUT /api/db/profile
    if (method === 'PUT' && pathname === '/api/db/profile') {
      enforceMemoryRateLimit(`node_profile_ip:${clientIp}`, 30, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      enforceMemoryRateLimit(`node_profile:${authUser.id}`, 25, 60_000);
      const body = await readJsonBody(req, 24_576);
      const patch =
        body && typeof body.profile === 'object' && body.profile !== null ? body.profile : body;
      const updatedUser = db.updateUserProfile(authUser.id, patch || {});
      sendJson(res, 200, { ok: true, user: updatedUser });
      return;
    }

    // 6b. POST /api/db/progress
    if (method === 'POST' && pathname === '/api/db/progress') {
      enforceMemoryRateLimit(`node_progress_ip:${clientIp}`, 40, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      enforceMemoryRateLimit(`node_progress:${authUser.id}`, 30, 60_000);
      const body = await readJsonBody(req, 8192);
      const updatedUser = db.applyProgressAction(authUser.id, body || {});
      sendJson(res, 200, { ok: true, user: updatedUser });
      return;
    }

    // 7. GET /api/db/matches (STRICT SELF-ONLY)
    if (method === 'GET' && pathname === '/api/db/matches') {
      enforceMemoryRateLimit(`node_db_read:${clientIp}`, 90, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      const queryUserId = parsedUrl.searchParams.get('userId')?.trim() || '';
      if (queryUserId && queryUserId !== authUser.id) {
        sendJson(res, 403, {
          ok: false,
          error: 'Bạn không có quyền truy cập lịch sử ván đấu của tài khoản khác.',
        });
        return;
      }
      const limit = Number(parsedUrl.searchParams.get('limit') || 50);
      const matches = db.listMatches(authUser.id, limit);
      sendJson(res, 200, { ok: true, matches });
      return;
    }

    // 8. POST /api/db/matches
    if (method === 'POST' && pathname === '/api/db/matches') {
      enforceMemoryRateLimit(`node_match_ip:${clientIp}`, 30, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      enforceMemoryRateLimit(`node_match_u:${authUser.id}`, 15, 60_000);
      const body = await readJsonBody(req, 40_960);
      const matchPayload =
        body && typeof body.match === 'object' && body.match !== null ? body.match : body;
      const match = db.recordMatch(authUser.id, matchPayload || {});
      sendJson(res, 200, { ok: true, match });
      return;
    }

    // 9. GET /api/db/friends
    if (method === 'GET' && pathname === '/api/db/friends') {
      enforceMemoryRateLimit(`node_db_read:${clientIp}`, 60, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      const overview = db.getFriendshipOverview(authUser.id);
      sendJson(res, 200, { ok: true, overview });
      return;
    }

    // 10. GET /api/db/friends/search
    if (method === 'GET' && pathname === '/api/db/friends/search') {
      enforceMemoryRateLimit(`node_fsearch_ip:${clientIp}`, 20, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      enforceMemoryRateLimit(`node_fsearch:${authUser.id}`, 20, 60_000);
      const q = parsedUrl.searchParams.get('q') ?? '';
      const results = db.searchUsers(authUser.id, q);
      sendJson(res, 200, { ok: true, results });
      return;
    }

    // 11. POST /api/db/friends/request
    if (method === 'POST' && pathname === '/api/db/friends/request') {
      enforceMemoryRateLimit(`node_fwrite_ip:${clientIp}`, 15, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      enforceMemoryRateLimit(`node_fwrite:${authUser.id}`, 15, 60_000);
      const body = await readJsonBody(req, 4096);
      const result = db.sendFriendRequest(authUser.id, body?.targetQuery ?? '');
      sendJson(res, 200, { ok: true, messageVi: result.messageVi, overview: result.overview });
      return;
    }

    // 12. POST /api/db/friends/respond
    if (method === 'POST' && pathname === '/api/db/friends/respond') {
      enforceMemoryRateLimit(`node_fwrite_ip:${clientIp}`, 20, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      enforceMemoryRateLimit(`node_fwrite:${authUser.id}`, 20, 60_000);
      const body = await readJsonBody(req, 4096);
      const result = db.respondFriendRequest(
        authUser.id,
        body?.targetUserId ?? '',
        body?.action ?? '',
      );
      sendJson(res, 200, { ok: true, messageVi: result.messageVi, overview: result.overview });
      return;
    }

    // 13. Boss Luffy Raid Mode (Server-Authoritative Moves, Cooldown & Completion)
    if (method === 'GET' && pathname === '/api/db/boss/luffy') {
      enforceMemoryRateLimit(`node_db_read:${clientIp}`, 60, 60_000);
      const token = extractSessionToken(req);
      const sessionUser = token ? db.getUserBySessionToken(token) : null;
      const status = db.getLuffyBossStatus(sessionUser?.id ?? '');
      sendJson(res, 200, { ok: true, status });
      return;
    }

    if (method === 'POST' && pathname === '/api/db/boss/luffy/start') {
      enforceMemoryRateLimit(`node_boss_start_ip:${clientIp}`, 12, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      enforceMemoryRateLimit(`node_boss_start:${authUser.id}`, 8, 60_000);
      const started = db.startLuffyBossChallenge(authUser.id);
      sendJson(res, 200, { ok: true, ...started });
      return;
    }

    if (method === 'POST' && pathname === '/api/db/boss/luffy/move') {
      enforceMemoryRateLimit(`node_boss_move_ip:${clientIp}`, 120, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      enforceMemoryRateLimit(`node_boss_move:${authUser.id}`, 90, 60_000);
      const body = await readJsonBody(req, 4096);
      const turn = db.playLuffyBossMove(authUser.id, body || {});
      sendJson(res, 200, { ok: true, ...turn });
      return;
    }

    if (method === 'POST' && pathname === '/api/db/boss/luffy/complete') {
      enforceMemoryRateLimit(`node_boss_done_ip:${clientIp}`, 15, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      enforceMemoryRateLimit(`node_boss_done:${authUser.id}`, 10, 60_000);
      const body = await readJsonBody(req, 32_768);
      const outcome = db.completeLuffyBossChallenge(authUser.id, body || {});
      const runtimeEnv = loadNodeRuntimeEnv();
      const grantSecret = runtimeEnv.VOICE_GRANT_HMAC_SECRET;
      let grant = null;
      const setCookies = [];
      if (outcome.voiceUnlocked && grantSecret) {
        grant = await issueInternalVoiceGrant('luffy', authUser.id, grantSecret);
        setCookies.push(
          buildVoiceGrantSetCookieHeader('luffy', grant, isSecure, VOICE_GRANT_DEFAULT_TTL_SEC),
        );
      }
      sendJson(res, 200, { ok: true, ...outcome, ...(grant ? { grant } : {}) }, {}, setCookies);
      return;
    }

    // 14. POST /api/db/auth/upgrade-guest (Strict 1 account / 24h / IP cap)
    if (method === 'POST' && pathname === '/api/db/auth/upgrade-guest') {
      enforceMemoryRateLimit(`node_auth_upgrade:${clientIp}`, 6, 15 * 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      enforceMemoryRateLimit(`node_auth_upgrade_u:${authUser.id}`, 6, 15 * 60_000);
      const body = await readJsonBody(req, 4096);
      const ipHash = await hashClientIdentifier(clientIp);
      const result = db.enforceDailyPasswordAccountQuota(ipHash, () =>
        db.upgradeGuestToPasswordAccount(authUser.id, body || {}),
      );
      sendJson(
        res,
        200,
        {
          ok: true,
          token: result.token,
          user: result.user,
          messageVi: 'Đã lưu tài khoản & mật khẩu bảo vệ ví Gem thành công!',
        },
        {},
        [buildSessionSetCookieHeader(result.token, isSecure)],
      );
      return;
    }

    // 15. Gem Wallet, Daily Check-in, Milestones
    const runtimeEnv = loadNodeRuntimeEnv();
    if (method === 'GET' && pathname === '/api/db/gems/status') {
      enforceMemoryRateLimit(`node_gem_read:${clientIp}`, 60, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      const status = db.getGemWalletStatus(authUser.id, runtimeEnv);
      sendJson(res, 200, { ok: true, status });
      return;
    }

    if (method === 'POST' && pathname === '/api/db/gems/checkin') {
      enforceMemoryRateLimit(`node_gem_checkin:${clientIp}`, 12, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      const out = db.claimDailyGemCheckin(authUser.id, runtimeEnv);
      sendJson(res, 200, { ok: true, ...out });
      return;
    }

    if (method === 'POST' && pathname === '/api/db/gems/claim-milestone') {
      enforceMemoryRateLimit(`node_gem_mile:${clientIp}`, 12, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      const ipHash = await hashClientIdentifier(clientIp);
      const body = await readJsonBody(req, 2048);
      const out = db.claimGemMilestone(authUser.id, body?.milestone || '', runtimeEnv, Date.now(), {
        ipHash,
      });
      sendJson(res, 200, { ok: true, ...out });
      return;
    }

    if (method === 'POST' && pathname === '/api/db/gems/open-voice-chest') {
      enforceMemoryRateLimit(`node_gem_chest:${clientIp}`, 25, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      const out = db.openVoiceChest(authUser.id, runtimeEnv);
      const grantSecret = runtimeEnv.VOICE_GRANT_HMAC_SECRET;
      let grant = null;
      const setCookies = [];
      if (grantSecret && out.wonVoiceId) {
        grant = await issueInternalVoiceGrant(out.wonVoiceId, authUser.id, grantSecret);
        setCookies.push(
          buildVoiceGrantSetCookieHeader(
            out.wonVoiceId,
            grant,
            isSecure,
            VOICE_GRANT_DEFAULT_TTL_SEC,
          ),
        );
      }
      sendJson(res, 200, { ok: true, ...out, ...(grant ? { grant } : {}) }, {}, setCookies);
      return;
    }

    if (method === 'POST' && pathname === '/api/db/gems/buy-piece-theme') {
      enforceMemoryRateLimit(`node_gem_shop:${clientIp}`, 25, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      const body = await readJsonBody(req, 2048);
      const out = db.purchasePieceTheme(authUser.id, body?.themeId || '', runtimeEnv);
      sendJson(res, 200, { ok: true, ...out });
      return;
    }

    // 16. Puzzle Leaderboard (Daily / Monthly / All-Time aligned to Vietnam UTC+7) & Verified Run Submission
    if (method === 'GET' && pathname === '/api/db/puzzle/leaderboard') {
      enforceMemoryRateLimit(`node_pzl_lb_read:${clientIp}`, 60, 60_000);
      const tokenIn = extractSessionToken(req);
      const viewer = tokenIn ? db.getUserBySessionToken(tokenIn) : null;
      const leaderboard = db.getPuzzleLeaderboard({
        period: parsedUrl.searchParams.get('period') || 'month',
        metric: parsedUrl.searchParams.get('metric') || 'blitz_3m',
        limit: parsedUrl.searchParams.get('limit') || '50',
        viewerUserId: viewer?.id || '',
      });
      sendJson(res, 200, { ok: true, ...leaderboard });
      return;
    }

    if (method === 'POST' && pathname === '/api/db/puzzle/start') {
      enforceMemoryRateLimit(`node_pzl_start:${clientIp}`, 35, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      enforceMemoryRateLimit(`node_pzl_start_u:${authUser.id}`, 30, 60_000);
      const runtimeEnv = loadNodeRuntimeEnv();
      const body = await readJsonBody(req, 2048);
      const started = db.startAuthoritativePuzzleRun(authUser.id, {
        mode: body?.mode,
        secret: resolvePuzzleRunHmacSecret(runtimeEnv),
      });
      sendJson(res, 200, { ok: true, ...started });
      return;
    }

    if (method === 'POST' && pathname === '/api/db/puzzle/move') {
      enforceMemoryRateLimit(`node_pzl_move:${clientIp}`, 180, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      enforceMemoryRateLimit(`node_pzl_move_u:${authUser.id}`, 160, 60_000);
      const body = await readJsonBody(req, 4096);
      const out = db.playAuthoritativePuzzleMove(authUser.id, {
        runId: body?.runId,
        moveUci: body?.moveUci,
        action: body?.action,
      });
      sendJson(res, 200, { ok: true, ...out });
      return;
    }

    if (method === 'POST' && pathname === '/api/db/puzzle/practice-check') {
      enforceMemoryRateLimit(`node_pzl_prac:${clientIp}`, 120, 60_000);
      const body = await readJsonBody(req, 4096);
      const out = evaluatePracticePuzzleStep({
        puzzleId: body?.puzzleId,
        stepIdx: body?.stepIdx,
        moveUci: body?.moveUci,
        revealSolution: Boolean(body?.revealSolution),
      });
      sendJson(res, 200, { ok: true, ...out });
      return;
    }

    if (method === 'POST' && pathname === '/api/db/puzzle/submit') {
      enforceMemoryRateLimit(`node_pzl_sub:${clientIp}`, 35, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      enforceMemoryRateLimit(`node_pzl_sub_u:${authUser.id}`, 30, 60_000);
      const runtimeEnv = loadNodeRuntimeEnv();
      const body = await readJsonBody(req, 8192);
      const runId = typeof body?.runId === 'string' ? body.runId.trim() : '';
      if (!runId) {
        sendJson(res, 403, {
          ok: false,
          error: 'Phiên xếp hạng bắt buộc chấm điểm trực tiếp từng nước trên máy chủ.',
        });
        return;
      }
      resolvePuzzleRunHmacSecret(runtimeEnv);
      const out = db.playAuthoritativePuzzleMove(authUser.id, {
        runId,
        action: 'finish',
      });
      const score = Number(out?.score || 0);
      const result = out?.recordedResult || {
        recorded: false,
        verifiedCount: score,
        blitzScore: out?.mode === 'blitz_3m' ? score : 0,
        survivalScore: out?.mode === 'survival_3' ? score : 0,
      };
      sendJson(res, 200, { ok: true, ...result });
      return;
    }

    if (method === 'POST' && pathname === '/api/db/puzzle/claim-voice-reward') {
      enforceMemoryRateLimit(`node_pzl_claim:${clientIp}`, 12, 60_000);
      const { user: authUser } = requireAuthenticatedUser(req, db);
      const runtimeEnv = loadNodeRuntimeEnv();
      const body = await readJsonBody(req, 2048);
      const out = db.claimPuzzleTop1VoiceReward(authUser.id, body || {}, runtimeEnv);
      const grantSecret = runtimeEnv.VOICE_GRANT_HMAC_SECRET;
      let grant = null;
      const setCookies = [];
      if (grantSecret && out.voiceId && out.outcomeType === 'unlocked') {
        grant = await issueInternalVoiceGrant(out.voiceId, authUser.id, grantSecret);
        setCookies.push(
          buildVoiceGrantSetCookieHeader(
            out.voiceId,
            grant,
            isSecure,
            VOICE_GRANT_DEFAULT_TTL_SEC,
          ),
        );
      }
      sendJson(res, 200, { ok: true, ...out, ...(grant ? { grant } : {}) }, {}, setCookies);
      return;
    }

    sendJson(res, 404, { ok: false, error: `Không tìm thấy API endpoint: ${method} ${pathname}` });
  } catch (err) {
    const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : 400;
    const extra =
      statusCode === 429 && err?.retryAfterSec ? { 'Retry-After': String(err.retryAfterSec) } : {};
    const message = toSafePublicErrorMessage(err, 'Yêu cầu không hợp lệ.');
    sendJson(res, statusCode, { ok: false, error: message }, extra);
  }
}

export async function handleNodeSepayWebhookHttpRequest(req, res, customDb) {
  const db = customDb || getDefaultDatabase();
  if (req.method !== 'POST') {
    sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
    return;
  }
  try {
    const trustProxy = process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true';
    const clientIp = extractClientIp(
      (h) => getNodeHeader(req, h),
      req.socket?.remoteAddress || '127.0.0.1',
      { trustProxy },
    );
    const runtimeEnv = loadNodeRuntimeEnv();
    const authCheck = verifySepayWebhookAuthHeader(
      getNodeHeader(req, 'authorization'),
      runtimeEnv.SEPAY_WEBHOOK_API_KEY,
    );
    if (!authCheck.ok) {
      if (authCheck.statusCode === 401) {
        const ipHash = await hashClientIdentifier(clientIp);
        enforceMemoryRateLimit(`node_sepay_wh_badauth:${ipHash}`, 20, 60_000);
      }
      sendJson(res, authCheck.statusCode, { success: false, error: authCheck.error });
      return;
    }
    enforceMemoryRateLimit(`node_sepay_wh:${clientIp}`, 120, 60_000);
    const payload = await readJsonBody(req, 32_768);
    const out = db.processSepayWebhook(payload, runtimeEnv);
    sendJson(res, 200, out);
  } catch (err) {
    const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : 400;
    const extra =
      statusCode === 429 && err?.retryAfterSec ? { 'Retry-After': String(err.retryAfterSec) } : {};
    sendJson(
      res,
      statusCode,
      { success: false, error: toSafePublicErrorMessage(err, 'Invalid webhook payload') },
      extra,
    );
  }
}
