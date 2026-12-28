export const SYNC_COOLDOWN_MS: number;
export const MAX_CSV_BYTES: number;
export const MAX_RECENT_ROWS: number;

export function computeFormSubmissionHash(params: {
  timestamp: string;
  publicCodes?: string[];
  usernames?: string[];
  ratingCell?: string;
  reviewCell?: string;
}): Promise<string>;

export function parseGoogleSheetCsvRows(csvText: string): string[][];

export function extractDuckChessIdentitiesFromInput(rawInput: string): {
  publicCodes: string[];
  usernames: string[];
};

export function syncGoogleFormVoiceRewards(options?: {
  db: {
    grantVoiceFromFormSubmission: (params: {
      publicCodes: string[];
      usernames: string[];
      submissionHash: string;
      voiceId?: string;
    }) =>
      | { granted: boolean; userId?: string; reason?: string }
      | Promise<{ granted: boolean; userId?: string; reason?: string }>;
  };
  csvUrl?: string;
  force?: boolean;
  fetchImpl?: typeof fetch;
  voiceId?: string;
  nowMs?: number;
}): Promise<{
  synced: boolean;
  throttled?: boolean;
  rowsChecked?: number;
  status?: number;
  error?: boolean;
  tooLarge?: boolean;
  grantedUserIds: string[];
}>;

export function resetGoogleFormSyncThrottleForTests(): void;
