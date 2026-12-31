export const FREE_DAILY_GAME_LIMIT: number;
export const CONSUME_MIN_PLY: number;
export const MAX_DAILY_PREVIEW_HITS: number;
export const GAME_HASH_IDLE_TTL_MS: number;
export const GAME_HASH_TTL_MS: number;
export const GAME_HASH_MAX_LIFETIME_MS: number;
export const DEFAULT_VIP_PRICE_VND: number;
export const VIP_DAYS_PER_MONTH: number;
export const HANDOFF_INIT_COOKIE: string;
export const HANDOFF_CHALLENGE_RE: RegExp;
export const ALLOWED_HANDOFF_REFERER_ORIGINS: Set<string>;

export function sha256Hex(input: string): Promise<string>;
export function deriveOAuthStateHmacKey(env: Record<string, unknown>): Promise<CryptoKey>;
export function sanitizeHandoffChallengeForRequest(
  rawHandoff: string,
  request: Request | { headers?: { get?: (name: string) => string | null } },
): string;
export function getVietnamDayWindow(nowMs?: number): { dateVn: string; nextResetAtMs: number };
export function ensureExtensionTables(d1: unknown): Promise<void>;
export function buildExtCorsHeaders(request: Request): Record<string, string>;
export function assertVerifiedExtensionUser(user: { provider?: string } | null | undefined): void;
export function formatUserTransferCode(publicCode: string): string;
export function resolveVipPriceVnd(env: Record<string, unknown>): number;
export function buildVietQrInfo(
  user: { publicCode: string },
  env: Record<string, unknown>,
): {
  configured: boolean;
  amountVnd: number;
  durationDays: number;
  bankId: string | null;
  accountNo: string | null;
  accountName: string | null;
  transferContent: string;
  qrImageUrl: string | null;
};
export function getQuotaStatusForUser(
  d1: unknown,
  user: Record<string, unknown>,
  env: Record<string, unknown>,
  nowMs?: number,
): Promise<Record<string, unknown>>;
export function consumeDailyGameForUser(
  d1: unknown,
  user: Record<string, unknown>,
  payload: { gameHash?: string; site?: string; ply?: number },
  env: Record<string, unknown>,
  nowMs?: number,
  clientIp?: string,
): Promise<{
  ok: boolean;
  allowed?: boolean;
  httpStatus?: number;
  code: string;
  error?: string;
  previewOnly?: boolean;
  alreadyCounted?: boolean;
  consumedNow?: boolean;
  [key: string]: unknown;
}>;
export function storeAuthHandoff(
  d1: unknown,
  handoffChallenge: string,
  sessionToken: string,
  userId: string,
  clientIp?: string,
  nowMs?: number,
): Promise<void>;
export function consumeAuthHandoff(
  d1: unknown,
  pollVerifier: string,
  clientIp?: string,
  nowMs?: number,
): Promise<{ token: string; userId: string } | null>;
export function extractPublicCodeCandidateFromTransfer(
  rawContent: string,
): { digits: string; dashedCode: string } | { digits: null; rawToken: string } | null;
export function handleSepayWebhookRequest(
  request: Request,
  d1: unknown,
  env: Record<string, unknown>,
  nowMs?: number,
): Promise<Response>;
export function resolvePolarVipMinCents(env: Record<string, unknown>): number;
export function isAllowedPolarCheckoutUrl(rawUrl: string): boolean;
export function buildPolarPaymentInfo(env: Record<string, unknown>): {
  provider: string;
  configured: boolean;
  productId: string | null;
  amountCents: number;
  currency: string;
  priceDisplay: string;
  durationDays: number;
  checkoutPath: string;
  verifyPath: string;
  fallbackCheckoutUrl: string | null;
};
export function verifyPolarStandardWebhook(
  rawBodyText: string,
  headersLike: Headers | Record<string, string | undefined>,
  rawWebhookSecret: string,
  nowMs?: number,
): Promise<{ ok: boolean; statusCode: number; error?: string; webhookId?: string }>;
export function handlePolarWebhookRequest(
  request: Request,
  d1: unknown,
  env: Record<string, unknown>,
  nowMs?: number,
): Promise<Response>;
export function handleExtensionApiRequest(
  request: Request,
  env: Record<string, unknown>,
  url: URL,
  clientIp: string,
): Promise<Response>;
