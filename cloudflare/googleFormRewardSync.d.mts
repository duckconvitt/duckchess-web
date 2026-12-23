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
}): Promise<{
  synced: boolean;
  throttled?: boolean;
  rowsChecked?: number;
  status?: number;
  error?: boolean;
  grantedUserIds: string[];
}>;

export function resetGoogleFormSyncThrottleForTests(): void;
