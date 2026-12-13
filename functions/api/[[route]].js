import worker from '../../cloudflare/worker.mjs';

/**
 * Cloudflare Pages Functions catch-all `/api/*` bridge.
 * Allows deploying via EITHER `npx wrangler deploy` (Workers Static Assets)
 * OR connecting GitHub directly to Cloudflare Pages + D1 binding `DB`.
 */
export async function onRequest(context) {
  return worker.fetch(context.request, context.env, context);
}
