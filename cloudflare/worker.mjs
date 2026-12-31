/**
 * Unified Cloudflare Worker Entrypoint for DuckChess.
 * Serves:
 * - Static SPA + Stockfish 19 WASM via Cloudflare Static Assets (`env.ASSETS`)
 * - `/api/db/*` via Cloudflare D1 Serverless SQLite (`env.DB`) + HttpOnly Secure SameSite=Lax Sessions
 * - `/api/voice/*` & `/api/tts` with Dedicated HMAC Expiring Session-Bound Voice Grants
 * - `/api/chess/import` via Chess.com & Lichess PGN/TCN importer
 */

import { resolveChessImportQuery } from '../backend/chessImport.mjs';
import { createCloudflareD1Service } from './d1Service.mjs';
import { handleEdgeTtsRequest } from './edgeTts.mjs';
import {
  extractApkVipPayCodeFromSepay,
  handleApkVipApiRequest,
  processApkVipSepayWebhookPayload,
} from './apkVipService.mjs';
import { handleExtensionApiRequest } from './extBillingService.mjs';
import { syncGoogleFormVoiceRewards } from './googleFormRewardSync.mjs';
import {
  computeInviteCodeCandidateInfo,
  extractSubmittedVoiceKey,
  getVerifiedInternalCodeInfo,
  INTERNAL_VOICE_PACKS,
  isInternalVoiceId,
  issueInternalVoiceGrant,
  resolveMahiruPackAudioBytes,
  resolveVoiceIdForAssetFile,
  verifyInternalVoiceGrant,
  VOICE_GRANT_DEFAULT_TTL_SEC,
} from './mahiruPack.mjs';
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
  isProtectedVoicePackPath,
  SECURITY_HEADERS,
  toSafePublicErrorMessage,
} from './securityGuard.mjs';
import {
  hasConflictingDualSepayMemos,
  verifySepayWebhookAuthHeader,
} from './sepayHelper.mjs';
import {
  evaluatePracticePuzzleStep,
  PUZZLE_NONCE_RETENTION_MS,
  resolvePuzzleRunHmacSecret,
} from './puzzleLeaderboardHelper.mjs';

const DEFAULT_MAX_BODY_BYTES = 49_152; // 48 KB strict JSON cap

function buildResponseHeaders(baseHeaders = {}, setCookies = []) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  for (const [k, v] of Object.entries(baseHeaders)) {
    if (v !== undefined && v !== null) {
      headers.set(k, String(v));
    }
  }
  for (const cookieStr of setCookies) {
    if (cookieStr) {
      headers.append('Set-Cookie', cookieStr);
    }
  }
  return headers;
}

function jsonResponse(payload, status = 200, extraHeaders = {}, setCookies = []) {
  const headers = buildResponseHeaders(
    {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
    setCookies,
  );
  return new Response(JSON.stringify(payload), { status, headers });
}

async function readRequestJson(request, maxBytes = DEFAULT_MAX_BODY_BYTES) {
  const contentLen = Number(request.headers.get('content-length') || 0);
  if (contentLen > maxBytes) {
    const err = new Error('Dữ liệu gửi lên vượt quá giới hạn cho phép.');
    err.statusCode = 413;
    throw err;
  }
  const raw = (await request.text()).trim();
  if (!raw) return {};
  if (raw.length > maxBytes) {
    const err = new Error('Dữ liệu gửi lên vượt quá giới hạn cho phép.');
    err.statusCode = 413;
    throw err;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('JSON root must be object');
    }
    return parsed;
  } catch {
    throw new Error('Dữ liệu JSON gửi lên không hợp lệ.');
  }
}

function extractSessionToken(request) {
  return extractSessionTokenFromHeaders((h) => request.headers.get(h)).token;
}

async function requireAuthenticatedUser(request, db) {
  const token = extractSessionToken(request);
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

function buildVoiceSecretsMap(env) {
  return {
    mahiru: env?.MAHIRU_CODE_HASHES || '',
    dopamine: env?.DOPAMINE_CODE_HASHES || '',
    aatrox: env?.AATROX_CODE_HASHES || '',
    rem: env?.REM_CODE_HASHES || '',
    luffy: env?.LUFFY_CODE_HASHES || '',
    doraemon: env?.DORAEMON_CODE_HASHES || '',
  };
}

function resolveVoiceGrantSecret(env) {
  return String(env?.VOICE_GRANT_HMAC_SECRET || '').trim();
}

/**
 * Verifies that the caller has BOTH:
 * 1. An active, non-revoked authenticated user session (`authUser`).
 * 2. Ownership of `targetVoiceId` verified via an unexpired `v3` grant signed with `VOICE_GRANT_HMAC_SECRET`
 *    whose `userId === authUser.id` (or direct D1 redemption ownership when renewing an expired 4h cookie).
 */
async function authorizeInternalVoiceAccess(request, env, targetVoiceId) {
  if (new URL(request.url).searchParams.has('key')) {
    // Reject URL query `?key=...` tokens outright so secrets can never travel in URLs
    return { allowed: false, status: 403, setCookies: [] };
  }
  const d1 = resolveD1Binding(env);
  if (!d1) return { allowed: false, status: 403, setCookies: [] };
  const db = createCloudflareD1Service(d1);
  const token = extractSessionToken(request);
  const authUser = token ? await db.getUserBySessionToken(token) : null;
  if (!authUser) {
    return { allowed: false, status: 401, setCookies: [] };
  }

  const grantSecret = resolveVoiceGrantSecret(env);
  if (!grantSecret) {
    return { allowed: false, status: 403, setCookies: [] };
  }

  const submittedGrant = extractSubmittedVoiceKey(
    (h) => request.headers.get(h),
    targetVoiceId,
  );
  if (submittedGrant) {
    const verified = await verifyInternalVoiceGrant(
      submittedGrant,
      targetVoiceId,
      grantSecret,
      { expectedUserId: authUser.id },
    );
    if (verified.valid && verified.userId === authUser.id) {
      return { allowed: true, status: 200, authUser, setCookies: [] };
    }
    // If an explicit X-Voice-Grant / X-Mahiru-Key header was forged, expired, or belonged to another user -> 403!
    const hasExplicitHeader = Boolean(
      (request.headers.get('x-voice-grant') || request.headers.get('x-mahiru-key') || '').trim(),
    );
    if (hasExplicitHeader) {
      return { allowed: false, status: 403, setCookies: [] };
    }
  }

  // Fallback / automatic 4-hour HttpOnly grant renewal from D1 redemption table for the authenticated owner
  const unlocks = await db.getVoiceUnlocksForUser(authUser.id);
  const ownsPack = unlocks.some((u) => u.voiceId === targetVoiceId);
  if (!ownsPack) {
    return { allowed: false, status: 403, setCookies: [] };
  }

  const isSecure = isHttpsRequest(request.url, (h) => request.headers.get(h));
  const freshGrant = await issueInternalVoiceGrant(targetVoiceId, authUser.id, grantSecret);
  const cookie = buildVoiceGrantSetCookieHeader(
    targetVoiceId,
    freshGrant,
    isSecure,
    VOICE_GRANT_DEFAULT_TTL_SEC,
  );
  return { allowed: true, status: 200, authUser, setCookies: [cookie] };
}

async function handleD1ApiRequest(request, env, url, clientIp) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: buildResponseHeaders({
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-DuckChess-Client',
      }),
    });
  }

  const isSecure = isHttpsRequest(request.url, (h) => request.headers.get(h));

  try {
    assertCsrfSafeMutation(request.method, request.url, (h) => request.headers.get(h));

    const db = createCloudflareD1Service(resolveD1Binding(env));
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method.toUpperCase();

    // 1. POST /api/db/auth/register
    if (method === 'POST' && pathname === '/api/db/auth/register') {
      enforceMemoryRateLimit(`auth_create:${clientIp}`, 10, 10 * 60_000);
      const ipHash = await hashClientIdentifier(clientIp);
      const body = await readRequestJson(request, 8192);
      const { token, user } = await db.enforceDailyPasswordAccountQuota(ipHash, () =>
        db.registerAccount(body),
      );
      return jsonResponse(
        { ok: true, token, user },
        200,
        {},
        [buildSessionSetCookieHeader(token, isSecure)],
      );
    }

    // 2. POST /api/db/auth/login (Atomic Fail-Closed Distributed Brute-Force Shield)
    if (method === 'POST' && pathname === '/api/db/auth/login') {
      enforceMemoryRateLimit(`auth_login:${clientIp}`, 10, 60_000);
      const body = await readRequestJson(request, 4096);
      const acctKey = String(body?.identifier || '')
        .trim()
        .replace(/^[@#]+/, '')
        .trim()
        .toLowerCase()
        .slice(0, 48);
      if (acctKey) {
        enforceMemoryRateLimit(`auth_login_acct:${acctKey}`, 6, 60_000);
      }
      const ipHash = await hashClientIdentifier(clientIp);
      await db.checkDistributedRateLimit(`auth_login_ip:${ipHash}`, 15, 15 * 60_000);
      if (acctKey) {
        const acctHash = await hashClientIdentifier(acctKey);
        await db.checkDistributedRateLimit(`auth_login_acct:${acctHash}`, 10, 15 * 60_000);
      }
      const { token, user } = await db.loginAccount(body);
      return jsonResponse(
        { ok: true, token, user },
        200,
        {},
        [buildSessionSetCookieHeader(token, isSecure)],
      );
    }

    // 3. POST /api/db/auth/oauth (Only 'quick' & 'guest' — Mock Google/Facebook blocked)
    if (method === 'POST' && pathname === '/api/db/auth/oauth') {
      enforceMemoryRateLimit(`auth_create:${clientIp}`, 5, 10 * 60_000);
      const body = await readRequestJson(request, 8192);
      if (body?.existingUserId) {
        return jsonResponse(
          {
            ok: false,
            error: 'Không được phép đăng nhập tài khoản hiện có mà không xác thực mật khẩu.',
          },
          403,
        );
      }
      const ipHash = await hashClientIdentifier(clientIp);
      await db.checkDistributedRateLimit(`auth_create:${ipHash}`, 8, 60 * 60_000);
      const { token, user } = await db.oauthOrQuickLogin(body);
      return jsonResponse(
        { ok: true, token, user },
        200,
        {},
        [buildSessionSetCookieHeader(token, isSecure)],
      );
    }

    // 3b. POST /api/db/auth/sync
    if (method === 'POST' && pathname === '/api/db/auth/sync') {
      enforceMemoryRateLimit(`auth_create:${clientIp}`, 5, 10 * 60_000);
      const tokenIn = extractSessionToken(request);
      const sessionUser = tokenIn ? await db.getUserBySessionToken(tokenIn) : null;
      const body = await readRequestJson(request, 16_384);
      const profilePayload =
        body && typeof body.user === 'object' && body.user !== null ? body.user : body;
      const { token, user } = await db.syncLocalUser(
        profilePayload || {},
        sessionUser?.id ?? null,
        async () => {
          const ipHash = await hashClientIdentifier(clientIp);
          await db.checkDistributedRateLimit(`auth_create:${ipHash}`, 8, 60 * 60_000);
        },
      );
      const cookies = token ? [buildSessionSetCookieHeader(token, isSecure)] : [];
      return jsonResponse({ ok: true, ...(token ? { token } : {}), user }, 200, {}, cookies);
    }

    // 4. POST /api/db/auth/logout
    if (method === 'POST' && pathname === '/api/db/auth/logout') {
      enforceMemoryRateLimit(`auth_logout:${clientIp}`, 20, 60_000);
      const token = extractSessionToken(request);
      await db.logoutSession(token);
      return jsonResponse(
        { ok: true },
        200,
        {},
        [
          buildSessionSetCookieHeader(null, isSecure),
          ...buildClearAllVoiceGrantCookies(isSecure),
        ],
      );
    }

    // 4b. POST /api/db/auth/password (Change or set password + revoke ALL old sessions)
    if (method === 'POST' && pathname === '/api/db/auth/password') {
      enforceMemoryRateLimit(`auth_pwd:${clientIp}`, 5, 15 * 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      const ipHash = await hashClientIdentifier(clientIp);
      await db.checkDistributedRateLimit(`auth_pwd:${ipHash}`, 8, 30 * 60_000);
      await db.checkDistributedRateLimit(`auth_pwd_u:${authUser.id}`, 6, 30 * 60_000);
      const body = await readRequestJson(request, 4096);
      const isPasswordUpgrade = authUser.provider !== 'password';
      const result = isPasswordUpgrade
        ? await db.enforceDailyPasswordAccountQuota(ipHash, () =>
            db.changePassword(authUser.id, body),
          )
        : await db.changePassword(authUser.id, body);
      return jsonResponse(
        {
          ok: true,
          token: result.token,
          user: result.user,
          revokedAllOldSessions: true,
          messageVi: 'Đã cập nhật mật khẩu và thu hồi toàn bộ các phiên đăng nhập cũ thành công!',
        },
        200,
        {},
        [buildSessionSetCookieHeader(result.token, isSecure)],
      );
    }

    // 4c. POST /api/db/auth/revoke-sessions (Revoke all sessions across devices)
    if (method === 'POST' && pathname === '/api/db/auth/revoke-sessions') {
      enforceMemoryRateLimit(`auth_revoke:${clientIp}`, 5, 10 * 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      const body = await readRequestJson(request, 2048);
      const rotateCurrent = body?.keepCurrent !== false;
      const res = await db.revokeAllSessions(authUser.id, { rotateCurrent });
      const cookies = res.token
        ? [buildSessionSetCookieHeader(res.token, isSecure)]
        : [
            buildSessionSetCookieHeader(null, isSecure),
            ...buildClearAllVoiceGrantCookies(isSecure),
          ];
      return jsonResponse(
        {
          ok: true,
          ...(res.token ? { token: res.token } : {}),
          messageVi: rotateCurrent
            ? 'Đã đăng xuất khỏi toàn bộ các thiết bị khác thành công!'
            : 'Đã thu hồi toàn bộ phiên đăng nhập trên mọi thiết bị.',
        },
        200,
        {},
        cookies,
      );
    }

    // 5. GET /api/db/me
    if (method === 'GET' && pathname === '/api/db/me') {
      enforceMemoryRateLimit(`db_read:${clientIp}`, 90, 60_000);
      const { user } = await requireAuthenticatedUser(request, db);
      return jsonResponse({ ok: true, user });
    }

    // 6. PUT /api/db/profile (Cosmetic & Voice Preferences ONLY — never Elo/XP/Streak)
    if (method === 'PUT' && pathname === '/api/db/profile') {
      enforceMemoryRateLimit(`profile_write:${clientIp}`, 30, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`profile_write_u:${authUser.id}`, 25, 60_000);
      const body = await readRequestJson(request, 24_576);
      const patch =
        body && typeof body.profile === 'object' && body.profile !== null ? body.profile : body;
      const updatedUser = await db.updateUserProfile(authUser.id, patch || {});
      return jsonResponse({ ok: true, user: updatedUser });
    }

    // 6b. POST /api/db/progress (Server-authoritative Elo / XP / Streak / Lesson & Boss unlock)
    if (method === 'POST' && pathname === '/api/db/progress') {
      enforceMemoryRateLimit(`progress_write:${clientIp}`, 40, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`progress_write_u:${authUser.id}`, 30, 60_000);
      const body = await readRequestJson(request, 8192);
      const updatedUser = await db.applyProgressAction(authUser.id, body || {});
      return jsonResponse({ ok: true, user: updatedUser });
    }

    // 7. GET /api/db/matches (STRICT SELF-ONLY)
    if (method === 'GET' && pathname === '/api/db/matches') {
      enforceMemoryRateLimit(`db_read:${clientIp}`, 90, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      const queryUserId = url.searchParams.get('userId')?.trim() || '';
      if (queryUserId && queryUserId !== authUser.id) {
        return jsonResponse(
          {
            ok: false,
            error: 'Bạn không có quyền truy cập lịch sử ván đấu của tài khoản khác.',
          },
          403,
        );
      }
      const limit = Number(url.searchParams.get('limit') || 50);
      const matches = await db.listMatches(authUser.id, limit);
      return jsonResponse({ ok: true, matches });
    }

    // 8. POST /api/db/matches (STRICT requireAuthenticatedUser)
    if (method === 'POST' && pathname === '/api/db/matches') {
      enforceMemoryRateLimit(`match_write:${clientIp}`, 30, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`match_write_u:${authUser.id}`, 15, 60_000);
      const body = await readRequestJson(request, 40_960);
      const matchPayload =
        body && typeof body.match === 'object' && body.match !== null ? body.match : body;
      const match = await db.recordMatch(authUser.id, matchPayload || {});
      return jsonResponse({ ok: true, match });
    }

    // 9. GET /api/db/friends
    if (method === 'GET' && pathname === '/api/db/friends') {
      enforceMemoryRateLimit(`db_read:${clientIp}`, 60, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      const overview = await db.getFriendshipOverview(authUser.id);
      return jsonResponse({ ok: true, overview });
    }

    // 10. GET /api/db/friends/search
    if (method === 'GET' && pathname === '/api/db/friends/search') {
      enforceMemoryRateLimit(`friend_search:${clientIp}`, 20, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`friend_search_u:${authUser.id}`, 20, 60_000);
      const q = url.searchParams.get('q') ?? '';
      const results = await db.searchUsers(authUser.id, q);
      return jsonResponse({ ok: true, results });
    }

    // 11. POST /api/db/friends/request
    if (method === 'POST' && pathname === '/api/db/friends/request') {
      enforceMemoryRateLimit(`friend_write:${clientIp}`, 15, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`friend_write_u:${authUser.id}`, 15, 60_000);
      const body = await readRequestJson(request, 4096);
      const result = await db.sendFriendRequest(authUser.id, body?.targetQuery ?? '');
      return jsonResponse({ ok: true, messageVi: result.messageVi, overview: result.overview });
    }

    // 12. POST /api/db/friends/respond
    if (method === 'POST' && pathname === '/api/db/friends/respond') {
      enforceMemoryRateLimit(`friend_write:${clientIp}`, 20, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      const body = await readRequestJson(request, 4096);
      const result = await db.respondFriendRequest(
        authUser.id,
        body?.targetUserId ?? '',
        body?.action ?? '',
      );
      return jsonResponse({ ok: true, messageVi: result.messageVi, overview: result.overview });
    }

    // 13. Boss Luffy Raid Mode — Server-Authoritative 10m Cooldown, Pity Scaling & Voice Reward
    if (method === 'GET' && pathname === '/api/db/boss/luffy') {
      enforceMemoryRateLimit(`db_read:${clientIp}`, 60, 60_000);
      const token = extractSessionToken(request);
      const sessionUser = token ? await db.getUserBySessionToken(token) : null;
      const status = await db.getLuffyBossStatus(sessionUser?.id ?? '');
      return jsonResponse({ ok: true, status });
    }

    if (method === 'POST' && pathname === '/api/db/boss/luffy/start') {
      enforceMemoryRateLimit(`boss_raid_start:${clientIp}`, 12, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`boss_raid_start_u:${authUser.id}`, 8, 60_000);
      const started = await db.startLuffyBossChallenge(authUser.id);
      return jsonResponse({ ok: true, ...started });
    }

    if (method === 'POST' && pathname === '/api/db/boss/luffy/move') {
      enforceMemoryRateLimit(`boss_raid_move:${clientIp}`, 120, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`boss_raid_move_u:${authUser.id}`, 90, 60_000);
      const body = await readRequestJson(request, 4096);
      const turn = await db.playLuffyBossMove(authUser.id, body || {});
      return jsonResponse({ ok: true, ...turn });
    }

    if (method === 'POST' && pathname === '/api/db/boss/luffy/complete') {
      enforceMemoryRateLimit(`boss_raid_done:${clientIp}`, 15, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`boss_raid_done_u:${authUser.id}`, 10, 60_000);
      const body = await readRequestJson(request, 32_768);
      const outcome = await db.completeLuffyBossChallenge(authUser.id, body || {});
      const grantSecret = resolveVoiceGrantSecret(env);
      let grant = null;
      const setCookies = [];
      if (outcome.voiceUnlocked && grantSecret) {
        grant = await issueInternalVoiceGrant('luffy', authUser.id, grantSecret);
        setCookies.push(
          buildVoiceGrantSetCookieHeader('luffy', grant, isSecure, VOICE_GRANT_DEFAULT_TTL_SEC),
        );
      }
      return jsonResponse({ ok: true, ...outcome, ...(grant ? { grant } : {}) }, 200, {}, setCookies);
    }

    // 14. POST /api/db/auth/upgrade-guest (Quick inline @username + password protection — strictly bound to 1 account/24h/IP quota!)
    if (method === 'POST' && pathname === '/api/db/auth/upgrade-guest') {
      enforceMemoryRateLimit(`auth_upgrade:${clientIp}`, 6, 15 * 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`auth_upgrade_u:${authUser.id}`, 6, 15 * 60_000);
      const body = await readRequestJson(request, 4096);
      const ipHash = await hashClientIdentifier(clientIp);
      const result = await db.enforceDailyPasswordAccountQuota(ipHash, () =>
        db.upgradeGuestToPasswordAccount(authUser.id, body || {}),
      );
      return jsonResponse(
        {
          ok: true,
          token: result.token,
          user: result.user,
          messageVi: 'Đã lưu tài khoản & mật khẩu bảo vệ ví Gem thành công!',
        },
        200,
        {},
        [buildSessionSetCookieHeader(result.token, isSecure)],
      );
    }

    // 15. Gem Wallet, Daily Check-in (+1 Gem), Milestones (+5 Gems Campaign / +5 Gems Luffy)
    if (method === 'GET' && pathname === '/api/db/gems/status') {
      enforceMemoryRateLimit(`gem_read_ip:${clientIp}`, 60, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`gem_read_u:${authUser.id}`, 45, 60_000);
      const status = await db.getGemWalletStatus(authUser.id, env);
      return jsonResponse({ ok: true, status });
    }

    if (method === 'POST' && pathname === '/api/db/gems/checkin') {
      enforceMemoryRateLimit(`gem_checkin_ip:${clientIp}`, 12, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`gem_checkin_u:${authUser.id}`, 8, 60_000);
      const out = await db.claimDailyGemCheckin(authUser.id, env);
      return jsonResponse({ ok: true, ...out });
    }

    if (method === 'POST' && pathname === '/api/db/gems/claim-milestone') {
      enforceMemoryRateLimit(`gem_mile_ip:${clientIp}`, 12, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`gem_mile_u:${authUser.id}`, 8, 60_000);
      const ipHash = await hashClientIdentifier(clientIp);
      const body = await readRequestJson(request, 2048);
      const out = await db.claimGemMilestone(authUser.id, body?.milestone || '', env, Date.now(), {
        ipHash,
      });
      return jsonResponse({ ok: true, ...out });
    }

    if (method === 'POST' && pathname === '/api/db/gems/open-voice-chest') {
      enforceMemoryRateLimit(`gem_chest_ip:${clientIp}`, 25, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`gem_chest_u:${authUser.id}`, 20, 60_000);
      const out = await db.openVoiceChest(authUser.id, env);
      const grantSecret = resolveVoiceGrantSecret(env);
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
      return jsonResponse({ ok: true, ...out, ...(grant ? { grant } : {}) }, 200, {}, setCookies);
    }

    if (method === 'POST' && pathname === '/api/db/gems/buy-piece-theme') {
      enforceMemoryRateLimit(`gem_shop_ip:${clientIp}`, 25, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`gem_shop_u:${authUser.id}`, 20, 60_000);
      const body = await readRequestJson(request, 2048);
      const out = await db.purchasePieceTheme(authUser.id, body?.themeId || '', env);
      return jsonResponse({ ok: true, ...out });
    }

    // 16. Puzzle Leaderboard (Daily / Monthly / All-Time aligned to Vietnam UTC+7) & Verified Run Submission
    if (method === 'GET' && pathname === '/api/db/puzzle/leaderboard') {
      enforceMemoryRateLimit(`pzl_lb_read:${clientIp}`, 60, 60_000);
      const tokenIn = extractSessionToken(request);
      const viewer = tokenIn ? await db.getUserBySessionToken(tokenIn) : null;
      const leaderboard = await db.getPuzzleLeaderboard({
        period: url.searchParams.get('period') || 'month',
        metric: url.searchParams.get('metric') || 'blitz_3m',
        limit: url.searchParams.get('limit') || '50',
        viewerUserId: viewer?.id || '',
      });
      return jsonResponse({ ok: true, ...leaderboard });
    }

    if (method === 'POST' && pathname === '/api/db/puzzle/start') {
      enforceMemoryRateLimit(`pzl_start_ip:${clientIp}`, 35, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`pzl_start_u:${authUser.id}`, 30, 60_000);
      const body = await readRequestJson(request, 2048);
      const started = await db.startAuthoritativePuzzleRun(authUser.id, {
        mode: body?.mode,
        secret: resolvePuzzleRunHmacSecret(env),
      });
      return jsonResponse({ ok: true, ...started });
    }

    if (method === 'POST' && pathname === '/api/db/puzzle/move') {
      enforceMemoryRateLimit(`pzl_move_ip:${clientIp}`, 180, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`pzl_move_u:${authUser.id}`, 160, 60_000);
      const body = await readRequestJson(request, 4096);
      const out = await db.playAuthoritativePuzzleMove(authUser.id, {
        runId: body?.runId,
        moveUci: body?.moveUci,
        action: body?.action,
      });
      return jsonResponse({ ok: true, ...out });
    }

    if (method === 'POST' && pathname === '/api/db/puzzle/practice-check') {
      enforceMemoryRateLimit(`pzl_prac_ip:${clientIp}`, 120, 60_000);
      const body = await readRequestJson(request, 4096);
      const out = evaluatePracticePuzzleStep({
        puzzleId: body?.puzzleId,
        stepIdx: body?.stepIdx,
        moveUci: body?.moveUci,
        revealSolution: Boolean(body?.revealSolution),
      });
      return jsonResponse({ ok: true, ...out });
    }

    if (method === 'POST' && pathname === '/api/db/puzzle/submit') {
      enforceMemoryRateLimit(`pzl_sub_ip:${clientIp}`, 35, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`pzl_sub_u:${authUser.id}`, 30, 60_000);
      const body = await readRequestJson(request, 8192);
      const runId = typeof body?.runId === 'string' ? body.runId.trim() : '';
      if (!runId) {
        return jsonResponse(
          {
            ok: false,
            error: 'Phiên xếp hạng bắt buộc chấm điểm trực tiếp từng nước trên máy chủ.',
          },
          403,
        );
      }
      resolvePuzzleRunHmacSecret(env);
      const out = await db.playAuthoritativePuzzleMove(authUser.id, {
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
      return jsonResponse({ ok: true, ...result });
    }

    if (method === 'POST' && pathname === '/api/db/puzzle/claim-voice-reward') {
      enforceMemoryRateLimit(`pzl_claim_ip:${clientIp}`, 12, 60_000);
      const { user: authUser } = await requireAuthenticatedUser(request, db);
      enforceMemoryRateLimit(`pzl_claim_u:${authUser.id}`, 8, 60_000);
      const body = await readRequestJson(request, 2048);
      const out = await db.claimPuzzleTop1VoiceReward(authUser.id, body || {}, env);
      const grantSecret = resolveVoiceGrantSecret(env);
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
      return jsonResponse({ ok: true, ...out, ...(grant ? { grant } : {}) }, 200, {}, setCookies);
    }

    return jsonResponse(
      { ok: false, error: `Không tìm thấy API endpoint: ${method} ${pathname}` },
      404,
    );
  } catch (err) {
    const status = typeof err?.statusCode === 'number' ? err.statusCode : 400;
    const extra =
      status === 429 && err?.retryAfterSec ? { 'Retry-After': String(err.retryAfterSec) } : {};
    const message = toSafePublicErrorMessage(err, 'Yêu cầu không hợp lệ.');
    return jsonResponse({ ok: false, error: message }, status, extra);
  }
}

async function handleEdgeChessImport(request, url, clientIp) {
  try {
    enforceMemoryRateLimit(`chess_import:${clientIp}`, 15, 60_000);
    let query = '';
    let knownUsernames = [];
    if (request.method === 'GET') {
      query = (url.searchParams.get('q') || '').slice(0, 32_000);
      const rawKnown = (url.searchParams.get('knownUsernames') || '').slice(0, 512);
      if (rawKnown) {
        knownUsernames = rawKnown
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 8);
      }
    } else if (request.method === 'POST') {
      const body = await readRequestJson(request, 36_864);
      query = String(body.query || body.q || '').slice(0, 32_000);
      if (Array.isArray(body.knownUsernames)) {
        knownUsernames = body.knownUsernames
          .filter((x) => typeof x === 'string')
          .slice(0, 8);
      }
    }

    const payload = await resolveChessImportQuery(query, { knownUsernames });
    return jsonResponse(payload, 200);
  } catch (err) {
    const status = typeof err?.statusCode === 'number' ? err.statusCode : 400;
    const extra =
      status === 429 && err?.retryAfterSec ? { 'Retry-After': String(err.retryAfterSec) } : {};
    const msg =
      err instanceof Error
        ? err.name === 'AbortError'
          ? 'Kết nối tới máy chủ cờ vua quá thời gian. Vui lòng thử lại.'
          : toSafePublicErrorMessage(err, 'Không thể tải ván đấu lúc này.')
        : 'Không thể tải ván đấu lúc này.';
    return jsonResponse({ ok: false, error: msg }, status, extra);
  }
}

function buildAudioResponseWithRange(request, bytes, contentType = 'audio/mpeg', setCookies = []) {
  const total = bytes.byteLength;
  const baseHeaders = {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, no-store',
  };
  const rangeHeader = request.headers.get('range');
  if (rangeHeader && rangeHeader.startsWith('bytes=')) {
    const [rawStart, rawEnd] = rangeHeader.replace(/^bytes=/, '').split('-');
    const start = rawStart ? Number.parseInt(rawStart, 10) : 0;
    const end = rawEnd ? Math.min(total - 1, Number.parseInt(rawEnd, 10)) : total - 1;
    if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && start < total) {
      const slice = bytes.subarray(start, end + 1);
      return new Response(slice, {
        status: 206,
        headers: buildResponseHeaders(
          {
            ...baseHeaders,
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Content-Length': String(slice.byteLength),
          },
          setCookies,
        ),
      });
    }
  }
  return new Response(bytes, {
    status: 200,
    headers: buildResponseHeaders(
      {
        ...baseHeaders,
        'Content-Length': String(total),
      },
      setCookies,
    ),
  });
}

async function readProtectedAssetBytes(env, originUrl, voiceId, relPath) {
  if (!env?.ASSETS || typeof env.ASSETS.fetch !== 'function') return null;
  const packDir = INTERNAL_VOICE_PACKS[voiceId]?.packDirName;
  if (!packDir) return null;
  const assetUrl = new URL(`/${packDir}/${relPath}`, originUrl);
  const res = await env.ASSETS.fetch(new Request(assetUrl.toString(), { method: 'GET' }));
  if (!res.ok) return null;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) return null;
  return new Uint8Array(await res.arrayBuffer());
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const clientIp = extractClientIp((h) => request.headers.get(h), '0.0.0.0', {
      trustCloudflareHeaders: true,
    });
    const isSecure = isHttpsRequest(request.url, (h) => request.headers.get(h));

    // Block all direct & URL-encoded public access to protected voice & coach assets
    if (isProtectedVoicePackPath(url.pathname)) {
      return jsonResponse({ ok: false, error: 'Forbidden' }, 403);
    }

    if (url.pathname === '/healthz') {
      return jsonResponse({
        ok: true,
        service: 'duckchess',
        runtime: 'cloudflare-workers',
        d1Bound: Boolean(resolveD1Binding(env)),
      });
    }

    // Real-time Server-to-Server SePay Webhook (`POST /api/sepay/webhook`)
    // Authenticated strictly via `Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>` (constant-time, fail-closed)
    if (request.method === 'POST' && url.pathname.replace(/\/+$/, '') === '/api/sepay/webhook') {
      try {
        const authCheck = verifySepayWebhookAuthHeader(
          request.headers.get('authorization'),
          env?.SEPAY_WEBHOOK_API_KEY,
        );
        if (!authCheck.ok) {
          if (authCheck.statusCode === 401) {
            const ipHash = await hashClientIdentifier(clientIp);
            enforceMemoryRateLimit(`sepay_wh_badauth:${ipHash}`, 20, 60_000);
          }
          return jsonResponse({ success: false, error: authCheck.error }, authCheck.statusCode);
        }
        enforceMemoryRateLimit(`sepay_wh:${clientIp}`, 120, 60_000);
        const payload = await readRequestJson(request, 32_768);
        if (!hasConflictingDualSepayMemos(payload) && extractApkVipPayCodeFromSepay(payload)) {
          const d1 = resolveD1Binding(env);
          if (!d1) {
            return jsonResponse({ ok: false, success: false, error: 'Database unavailable.' }, 503);
          }
          const apkOut = await processApkVipSepayWebhookPayload(d1, payload, env);
          return jsonResponse(apkOut, 200);
        }
        const db = createCloudflareD1Service(resolveD1Binding(env));
        const out = await db.processSepayWebhook(payload, env);
        return jsonResponse(out, 200);
      } catch (err) {
        const status = typeof err?.statusCode === 'number' ? err.statusCode : 400;
        const extra =
          status === 429 && err?.retryAfterSec ? { 'Retry-After': String(err.retryAfterSec) } : {};
        return jsonResponse(
          { success: false, error: toSafePublicErrorMessage(err, 'Invalid webhook payload') },
          status,
          extra,
        );
      }
    }

    const voiceSecrets = buildVoiceSecretsMap(env);
    const grantSecret = resolveVoiceGrantSecret(env);

    // Internal Voice Status Sync (sets 4h HttpOnly expiring grant cookies bound to active session)
    if (request.method === 'GET' && url.pathname === '/api/voice/status') {
      try {
        enforceMemoryRateLimit(`voice_status:${clientIp}`, 30, 60_000);
        const sessionExtract = extractSessionTokenFromHeaders((h) => request.headers.get(h));
        const token = sessionExtract.token;
        if (!token) {
          return jsonResponse({ ok: true, unlocked: false, unlockedVoices: [], grants: {} });
        }
        const db = createCloudflareD1Service(resolveD1Binding(env));
        const authUser = await db.getUserBySessionToken(token);
        if (!authUser) {
          return jsonResponse({ ok: true, unlocked: false, unlockedVoices: [], grants: {} });
        }
        let unlocks = await db.getVoiceUnlocksForUser(authUser.id);
        let newlyGrantedFromReview = false;
        const googleFormCsvUrl = String(env?.GOOGLE_FORM_CSV_URL || '').trim();
        const requestedFormSync = url.searchParams.get('syncForm') === '1';
        if (
          googleFormCsvUrl &&
          (requestedFormSync || !unlocks.some((u) => u.voiceId === 'mahiru'))
        ) {
          const hadMahiruBefore = unlocks.some((u) => u.voiceId === 'mahiru');
          // Never allow client query `?syncForm=1` to bypass the 60s server-side cooldown
          const syncOutcome = await syncGoogleFormVoiceRewards({
            db,
            csvUrl: googleFormCsvUrl,
          });
          if (syncOutcome.grantedUserIds.length > 0) {
            unlocks = await db.getVoiceUnlocksForUser(authUser.id);
            if (!hadMahiruBefore && unlocks.some((u) => u.voiceId === 'mahiru')) {
              newlyGrantedFromReview = true;
            }
          }
        }

        const grants = {};
        const unlockedVoices = [];
        const setCookies = [];
        if (sessionExtract.source === 'bearer') {
          setCookies.push(buildSessionSetCookieHeader(token, isSecure));
        }
        for (const item of unlocks) {
          if (isInternalVoiceId(item.voiceId)) {
            unlockedVoices.push(item.voiceId);
            if (grantSecret) {
              const grant = await issueInternalVoiceGrant(item.voiceId, authUser.id, grantSecret);
              grants[item.voiceId] = grant;
              setCookies.push(
                buildVoiceGrantSetCookieHeader(
                  item.voiceId,
                  grant,
                  isSecure,
                  VOICE_GRANT_DEFAULT_TTL_SEC,
                ),
              );
            }
          }
        }
        return jsonResponse(
          {
            ok: true,
            unlocked: unlockedVoices.length > 0,
            newlyGrantedFromReview,
            userId: authUser.id,
            unlockedVoices,
            grants,
          },
          200,
          {},
          setCookies,
        );
      } catch {
        return jsonResponse({ ok: true, unlocked: false, unlockedVoices: [], grants: {} });
      }
    }

    // One-Time 1-Code-Per-Account Internal Voice Unlock & Redemption
    // (ATOMIC FAIL-CLOSED DISTRIBUTED RATE LIMIT BEFORE CODE CHECK + PASSWORD ACCOUNT REQUIRED)
    if (request.method === 'POST' && url.pathname === '/api/voice/unlock') {
      try {
        assertCsrfSafeMutation(request.method, request.url, (h) => request.headers.get(h));
        enforceMemoryRateLimit(`voice_unlock_ip:${clientIp}`, 5, 15 * 60_000);

        const db = createCloudflareD1Service(resolveD1Binding(env));
        const { user: authUser } = await requireAuthenticatedUser(request, db);
        enforceMemoryRateLimit(`voice_unlock_u:${authUser.id}`, 5, 15 * 60_000);

        // Require an identified account (password or Google OAuth) so 1-time invite codes are NEVER stranded on ephemeral guest profiles (`MEDIUM-01`)
        if (
          !(
            authUser.provider === 'password' ||
            authUser.provider === 'google' ||
            Boolean(authUser.hasPassword)
          )
        ) {
          return jsonResponse(
            {
              ok: false,
              error:
                'Vui lòng đặt mật khẩu bảo vệ tài khoản hoặc đăng nhập Google trước khi kích hoạt mã nội bộ dùng 1 lần (để không mất mã khi đăng xuất hoặc đổi máy).',
            },
            403,
          );
        }

        // CRITICAL: Enforce atomic fail-closed distributed D1 rate-limit BEFORE verifying the invite code!
        const ipHash = await hashClientIdentifier(clientIp);
        await db.checkDistributedRateLimit(`voice_unlock_ip:${ipHash}`, 6, 30 * 60_000, {
          failClosed: true,
        });
        await db.checkDistributedRateLimit(`voice_unlock_u:${authUser.id}`, 6, 30 * 60_000, {
          failClosed: true,
        });

        if (!grantSecret) {
          return jsonResponse(
            { ok: false, error: 'Máy chủ chưa cấu hình khóa bảo mật giọng đọc nội bộ.' },
            503,
          );
        }

        const body = await readRequestJson(request, 4096);
        const submitted = body?.code || '';

        let codeInfo = await getVerifiedInternalCodeInfo(submitted, voiceSecrets);
        if (!codeInfo) {
          const candidate = await computeInviteCodeCandidateInfo(submitted);
          if (
            candidate &&
            (await db.isValidChestGiftCodeHash(candidate.codeHash, candidate.voiceId))
          ) {
            codeInfo = { voiceId: candidate.voiceId, codeHash: candidate.codeHash };
          }
        }
        if (!codeInfo) {
          return jsonResponse(
            { ok: false, error: 'Mã nội bộ không chính xác hoặc không tồn tại.' },
            403,
          );
        }

        const redemption = await db.redeemVoiceInviteCode(
          authUser.id,
          codeInfo.codeHash,
          codeInfo.voiceId,
        );
        const grant = await issueInternalVoiceGrant(codeInfo.voiceId, authUser.id, grantSecret);
        const grantCookie = buildVoiceGrantSetCookieHeader(
          codeInfo.voiceId,
          grant,
          isSecure,
          VOICE_GRANT_DEFAULT_TTL_SEC,
        );
        return jsonResponse(
          {
            ok: true,
            unlocked: true,
            voiceId: codeInfo.voiceId,
            userId: authUser.id,
            grant,
            status: redemption.status,
            messageVi: redemption.messageVi,
          },
          200,
          {},
          [grantCookie],
        );
      } catch (err) {
        const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : 400;
        const extra =
          statusCode === 429 && err?.retryAfterSec
            ? { 'Retry-After': String(err.retryAfterSec) }
            : {};
        return jsonResponse(
          { ok: false, error: toSafePublicErrorMessage(err, 'Yêu cầu không hợp lệ.') },
          statusCode,
          extra,
        );
      }
    }

    // Protected Coach Portrait Assets — strictly requires active caller session + matching unexpired v3 grant
    if (request.method === 'GET' && url.pathname.startsWith('/api/voice/asset/')) {
      try {
        enforceMemoryRateLimit(`voice_asset:${clientIp}`, 60, 60_000);
      } catch (err) {
        return jsonResponse(
          { ok: false, error: toSafePublicErrorMessage(err) },
          429,
          err?.retryAfterSec ? { 'Retry-After': String(err.retryAfterSec) } : {},
        );
      }
      const fileName = url.pathname.slice('/api/voice/asset/'.length);
      const targetVoiceId = resolveVoiceIdForAssetFile(fileName);
      if (!targetVoiceId) {
        return jsonResponse({ ok: false, error: 'Not Found' }, 404);
      }
      const authCheck = await authorizeInternalVoiceAccess(request, env, targetVoiceId);
      if (!authCheck.allowed) {
        return jsonResponse({ ok: false, error: 'Forbidden' }, authCheck.status);
      }
      const imgBytes = await readProtectedAssetBytes(
        env,
        url.origin,
        targetVoiceId,
        `coaches/${fileName}`,
      );
      if (!imgBytes) {
        return jsonResponse({ ok: false, error: 'Asset unavailable' }, 404);
      }
      return new Response(imgBytes, {
        status: 200,
        headers: buildResponseHeaders(
          {
            'Content-Type': 'image/png',
            'Content-Length': String(imgBytes.byteLength),
            'Cache-Control': 'private, no-store',
          },
          authCheck.setCookies,
        ),
      });
    }

    if (url.pathname === '/api/ext/apk-vip' || url.pathname.startsWith('/api/ext/apk-vip/')) {
      return handleApkVipApiRequest(request, env, url, clientIp);
    }

    if (url.pathname.startsWith('/api/ext/') || url.pathname === '/ext-auth') {
      return handleExtensionApiRequest(request, env, url, clientIp);
    }

    if (url.pathname.startsWith('/api/db/')) {
      return handleD1ApiRequest(request, env, url, clientIp);
    }

    if (request.method === 'GET' && url.pathname === '/api/tts/status') {
      return jsonResponse({
        mahiruReady: true,
        dopamineReady: true,
        aatroxReady: true,
        remReady: true,
        luffyReady: true,
        doraemonReady: true,
        device: 'Cloudflare Global Edge (24/7 Mobile & Web)',
        modelName: 'F5-TTS Vietnamese Pack',
        referenceClips: 4,
      });
    }

    if (request.method === 'GET' && url.pathname.startsWith('/api/tts')) {
      try {
        enforceMemoryRateLimit(`tts:${clientIp}`, 120, 60_000);
      } catch (err) {
        return jsonResponse(
          { ok: false, error: err.message },
          429,
          err?.retryAfterSec ? { 'Retry-After': String(err.retryAfterSec) } : {},
        );
      }
      const rawText = url.searchParams.get('text') || '';
      if (rawText.length > 520) {
        return jsonResponse(
          { ok: false, error: 'Nội dung giọng đọc vượt quá độ dài tối đa 520 ký tự.' },
          400,
        );
      }
      const gender = url.searchParams.get('gender') || 'female';
      if (isInternalVoiceId(gender)) {
        const authCheck = await authorizeInternalVoiceAccess(request, env, gender);
        if (!authCheck.allowed) {
          return jsonResponse(
            { ok: false, error: 'Cần đăng nhập tài khoản đã mở khóa Mã Nội Bộ để dùng giọng đọc này.' },
            authCheck.status,
          );
        }
        if (url.searchParams.get('prefetch') === '1') {
          return jsonResponse({ ok: true, cached: true }, 200, {}, authCheck.setCookies);
        }
        const mp3Bytes = await resolveMahiruPackAudioBytes(rawText, (relPath) =>
          readProtectedAssetBytes(env, url.origin, gender, relPath),
        );
        if (mp3Bytes && mp3Bytes.byteLength > 256) {
          return buildAudioResponseWithRange(
            request,
            mp3Bytes,
            'audio/mpeg',
            authCheck.setCookies,
          );
        }
        // Unscripted phrase on an internal pre-recorded voice pack -> stay silent (NEVER fall back to Edge-TTS!)
        return new Response(null, {
          status: 204,
          headers: buildResponseHeaders(
            {
              'Cache-Control': 'private, no-store',
              'X-Voice-Pack-Miss': '1',
            },
            authCheck.setCookies,
          ),
        });
      }
      try {
        enforceMemoryRateLimit(`tts_edge:${clientIp}`, 45, 60_000);
      } catch (err) {
        return jsonResponse(
          { ok: false, error: err.message },
          429,
          err?.retryAfterSec ? { 'Retry-After': String(err.retryAfterSec) } : {},
        );
      }
      return handleEdgeTtsRequest(request, ctx);
    }

    if (
      (request.method === 'GET' || request.method === 'POST') &&
      url.pathname.startsWith('/api/chess/import')
    ) {
      return handleEdgeChessImport(request, url, clientIp);
    }

    if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
      const assetRes = await env.ASSETS.fetch(request);
      const nextHeaders = new Headers(assetRes.headers);
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
        if (!nextHeaders.has(k)) {
          nextHeaders.set(k, v);
        }
      }
      return new Response(assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers: nextHeaders,
      });
    }

    return jsonResponse({ ok: false, error: 'Not Found' }, 404);
  },

  async scheduled(_event, env, ctx) {
    const d1 = resolveD1Binding(env);
    if (!d1) return;
    const db = createCloudflareD1Service(d1);
    const nowMs = Date.now();
    const task = (async () => {
      await db.settleCompletedPuzzlePeriods(nowMs).catch(() => {});
      await d1
        .batch([
          d1
            .prepare('DELETE FROM puzzle_run_nonces WHERE created_at_ms < ?')
            .bind(Math.floor(nowMs - PUZZLE_NONCE_RETENTION_MS)),
          d1
            .prepare('DELETE FROM puzzle_active_runs WHERE started_at_ms < ?')
            .bind(Math.floor(nowMs - 24 * 3600_000)),
        ])
        .catch(() => {});
      await db.purgeTestAndSpamAccountsBatch(2500, nowMs).catch(() => {});
    })();
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(task);
    } else {
      await task;
    }
  },
};
