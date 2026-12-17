import { isProtectedVoicePackPath, SECURITY_HEADERS } from '../cloudflare/securityGuard.mjs';

/**
 * Cloudflare Pages Global Middleware.
 * Ensures that even if the project is deployed to Cloudflare Pages (instead of Workers Static Assets),
 * direct requests to `/_*_pack/*` (including URL-encoded `%5f` or `//` variants) are strictly blocked
 * with HTTP 403 Forbidden and all responses carry strict CSP & anti-clickjacking headers.
 */
export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (isProtectedVoicePackPath(url.pathname)) {
    return new Response(JSON.stringify({ ok: false, error: 'Forbidden' }), {
      status: 403,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...SECURITY_HEADERS,
      },
    });
  }

  const response = await context.next();
  const nextHeaders = new Headers(response.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    if (!nextHeaders.has(k)) {
      nextHeaders.set(k, v);
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: nextHeaders,
  });
}
