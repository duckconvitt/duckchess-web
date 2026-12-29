export const CONTENT_SECURITY_POLICY: string;
export const SECURITY_HEADERS: Record<string, string>;
export const SESSION_COOKIE_NAME: string;
export const VOICE_GRANT_COOKIE_PREFIX: string;
export const SESSION_TOKEN_RE: RegExp;
export const SESSION_MAX_AGE_MS: number;
export const SESSION_MAX_AGE_SEC: number;
export const MAX_SESSIONS_PER_USER: number;

export function __setRateLimitBypassForTests(bypass: boolean): void;
export function __resetMemoryRateLimits(): void;
export function isProtectedVoicePackPath(rawPathname: string): boolean;
export function extractClientIp(
  headersGetFn: (name: string) => string | null | undefined,
  fallbackIp?: string,
  options?: { trustCloudflareHeaders?: boolean; trustProxy?: boolean },
): string;
export function normalizeClientIdentifierForHash(rawValue: string): string;
export function hashClientIdentifier(rawValue: string): Promise<string>;
export function enforceMemoryRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number,
): void;
export function isValidSessionTokenFormat(token: unknown): token is string;
export function parseCookieHeader(rawCookieHeader: string | null | undefined): Record<string, string>;
export function extractSessionTokenFromHeaders(
  headersGetFn: (name: string) => string | null | undefined,
): { token: string | null; source: 'bearer' | 'cookie' | null };
export function isHttpsRequest(
  urlStr: string,
  headersGetFn?: (name: string) => string | null | undefined,
): boolean;
export function buildSessionSetCookieHeader(token: string | null, isSecure?: boolean): string;
export function buildVoiceGrantSetCookieHeader(
  voiceId: string,
  grantToken: string | null,
  isSecure?: boolean,
  maxAgeSec?: number,
): string;
export function buildClearAllVoiceGrantCookies(isSecure?: boolean): string[];
export function assertCsrfSafeMutation(
  method: string,
  requestUrlStr: string,
  headersGetFn: (name: string) => string | null | undefined,
): void;
export function escapeSqlLikeLiteral(raw: string): string;
export function toSafePublicErrorMessage(err: unknown, fallbackVi?: string): string;
export function sanitizePlainText(raw: unknown, maxLen?: number): string;
export function sanitizeAllowedProfilePatch(
  cur: Record<string, unknown>,
  patch?: Record<string, unknown>,
): Record<string, unknown>;
export function computeServerProgressionPatch(
  cur: Record<string, unknown>,
  actionPayload?: Record<string, unknown>,
): Record<string, unknown>;
export function sanitizeIncomingMatchPayload(
  ownerUserId: string,
  payload?: Record<string, unknown>,
  fallbackRandomHex?: string,
): {
  id: string;
  userId: string;
  mode: string;
  timeLabel: string;
  whiteName: string;
  blackName: string;
  whiteElo: number | null;
  blackElo: number | null;
  playerSide: 'w' | 'b';
  result: string;
  outcome: string;
  accuracy: number | null;
  movesCount: number;
  pgn: string;
  playedAt: string;
};
