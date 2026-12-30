export type InternalVoiceId = 'mahiru' | 'dopamine' | 'aatrox' | 'rem' | 'luffy' | 'doraemon';

export const VOICE_GRANT_DEFAULT_TTL_SEC: number;
export const VOICE_GRANT_MAX_TTL_SEC: number;

export const INTERNAL_VOICE_PACKS: Record<
  InternalVoiceId,
  {
    id: InternalVoiceId;
    packDirName: string;
    salt: string;
    codeRe: RegExp;
    grantPrefix: string;
    secretEnvKey: string;
    assets: string[];
  }
>;

export interface VoiceGrantIssueOptions {
  nowMs?: number;
  ttlSec?: number;
}

export interface VoiceGrantVerifyOptions {
  expectedUserId?: string;
  nowMs?: number;
}

export function isInternalVoiceId(v: unknown): v is InternalVoiceId;
export function resolveVoiceIdForAssetFile(fileName: string): InternalVoiceId | null;
export function sanitizeMahiruServerText(raw: string): string;
export function exactHash20(cleanText: string): Promise<string>;
export function normalizeInviteCode(rawCode: string): string;
export function detectInviteCodeVoiceId(rawCode: string): InternalVoiceId | null;
export function getVerifiedInternalCodeInfo(
  rawCode: string,
  secretsByVoice: Partial<Record<InternalVoiceId, string | undefined>>,
): Promise<{ voiceId: InternalVoiceId; codeHash: string } | null>;
export function getVerifiedMahiruCodeHash(
  rawCode: string,
  hashesCsv: string | undefined,
  voiceId?: InternalVoiceId,
): Promise<string | null>;
export function verifyMahiruInviteCode(
  rawCode: string,
  hashesCsv: string | undefined,
  voiceId?: InternalVoiceId,
): Promise<boolean>;
export function issueInternalVoiceGrant(
  voiceId: InternalVoiceId,
  userId: string,
  grantHmacSecret: string | undefined,
  options?: VoiceGrantIssueOptions,
): Promise<string>;
export function verifyInternalVoiceGrant(
  rawGrant: string,
  expectedVoiceId: InternalVoiceId,
  grantHmacSecret: string | undefined,
  options?: VoiceGrantVerifyOptions,
): Promise<{
  valid: boolean;
  userId: string | null;
  voiceId: InternalVoiceId | null;
  expSec: number | null;
}>;
export function issueMahiruUserGrant(
  userId: string,
  grantHmacSecret: string | undefined,
  options?: VoiceGrantIssueOptions,
): Promise<string>;
export function verifyMahiruUserGrant(
  rawGrant: string,
  grantHmacSecret: string | undefined,
  options?: VoiceGrantVerifyOptions,
): Promise<{ valid: boolean; userId: string | null; expSec: number | null }>;
export function extractSubmittedVoiceKey(
  headersGetFn: (headerName: string) => string | null | undefined,
  targetVoiceId?: InternalVoiceId,
): string;
export function composeDynamicChessPhraseSlugs(cleanText: string): string[];
export function concatMp3Buffers(arrays: Uint8Array[]): Uint8Array;
export function resolveMahiruPackAudioBytes(
  rawText: string,
  readPackAsset: (relPath: string) => Promise<Uint8Array | null>,
): Promise<Uint8Array | null>;
export function encryptGiftCodeForStorage(
  plainCode: string,
  rawSecret: string | undefined,
): Promise<string | null>;
export function decryptStoredGiftCode(
  storedValue: string | null | undefined,
  rawSecret: string | undefined,
): Promise<string | null>;
export function maskRedeemedGiftCode(plainCode: string | null | undefined): string | null;
