/**
 * Automatic Google Form -> DuckChess Voice Reward Sync Engine
 * Compatible with both Cloudflare Workers (WebCrypto + fetch) and Node.js 20+.
 *
 * Parses the 5-column Google Sheet CSV linked to the DuckChess Review Form:
 *   Col 0: Timestamp
 *   Col 1: DuckChess Username or Public ID (e.g. "@vit_ngao_nghe · DC-100001", "DC-100001", "vit_ngao_nghe")
 *   Col 2: Star Rating (1-5)
 *   Col 3: Favorite Features
 *   Col 4: Detailed Review Text
 *
 * Each valid submission row gets a deterministic SHA-256 `submissionHash` so:
 *   1. Any valid DuckChess ID (`DC-XXXXXX`) or `username` entered in Col 1 automatically receives `mahiru` voice unlock.
 *   2. 1 Form submission row can unlock at most 1 DuckChess account (primary key `code_hash` in `voice_pack_redemptions`).
 */

const SYNC_COOLDOWN_MS = 2_500;
const FETCH_TIMEOUT_MS = 3_800;
const MIN_REVIEW_TEXT_CHARS = 3;

let lastSyncTimestampMs = 0;
let inFlightSyncPromise = null;

async function sha256Hex(input) {
  const bytes = new TextEncoder().encode(String(input));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * RFC-4180 compliant CSV parser supporting multi-line quoted review paragraphs and `""` escapes.
 */
export function parseGoogleSheetCsvRows(csvText) {
  const text = String(csvText ?? '').replace(/^\uFEFF/, '');
  if (!text.trim()) return [];

  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

/**
 * Extracts candidate DuckChess Public Codes (`DC-100001`) and Usernames (`vit_ngao_nghe`)
 * from free-form or pre-filled Question 1 input.
 */
export function extractDuckChessIdentitiesFromInput(rawInput) {
  const raw = String(rawInput ?? '').trim();
  if (!raw || raw.length > 160) {
    return { publicCodes: [], usernames: [] };
  }

  const publicCodeSet = new Set();
  const dcRegex = /\bDC[-\s]?(\d{6})\b/gi;
  let dcMatch;
  while ((dcMatch = dcRegex.exec(raw)) !== null) {
    publicCodeSet.add(`DC-${dcMatch[1]}`);
  }

  const usernameSet = new Set();
  const atRegex = /@([a-zA-Z0-9_]{3,32})\b/g;
  let atMatch;
  while ((atMatch = atRegex.exec(raw)) !== null) {
    usernameSet.add(atMatch[1].toLowerCase());
  }

  // Also check segments separated by `·`, `|`, `/`, `,`, or parentheses for bare usernames
  const stripped = raw.replace(/\bDC[-\s]?\d{6}\b/gi, ' ');
  for (const part of stripped.split(/[·|/(),;\s]+/)) {
    const clean = part.replace(/^[@#]+/, '').trim();
    if (/^[a-zA-Z0-9_]{3,32}$/.test(clean) && !/^dc$/i.test(clean)) {
      usernameSet.add(clean.toLowerCase());
    }
  }

  return {
    publicCodes: Array.from(publicCodeSet),
    usernames: Array.from(usernameSet),
  };
}

/**
 * Fetches the linked Google Form CSV and grants `mahiru` to any matching DuckChess user ID / username.
 */
export async function syncGoogleFormVoiceRewards({
  db,
  csvUrl,
  force = false,
  fetchImpl = globalThis.fetch,
  voiceId = 'mahiru',
} = {}) {
  const cleanUrl = String(csvUrl ?? '').trim();
  if (!cleanUrl || !db || typeof db.grantVoiceFromFormSubmission !== 'function' || typeof fetchImpl !== 'function') {
    return { synced: false, grantedUserIds: [] };
  }

  const now = Date.now();
  if (!force && now - lastSyncTimestampMs < SYNC_COOLDOWN_MS) {
    return { synced: false, throttled: true, grantedUserIds: [] };
  }

  if (inFlightSyncPromise) {
    return inFlightSyncPromise;
  }

  inFlightSyncPromise = (async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const sep = cleanUrl.includes('?') ? '&' : '?';
      const bustUrl = `${cleanUrl}${sep}_cb=${Math.floor(Date.now() / 1000)}`;
      const res = await fetchImpl(bustUrl, {
        method: 'GET',
        headers: { Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.8' },
        signal: controller.signal,
      });
      if (!res.ok) {
        return { synced: false, status: res.status, grantedUserIds: [] };
      }

      const csvText = await res.text();
      lastSyncTimestampMs = Date.now();

      const rows = parseGoogleSheetCsvRows(csvText);
      if (rows.length <= 1) {
        return { synced: true, rowsChecked: 0, grantedUserIds: [] };
      }

      const grantedUserIds = [];
      // Skip row 0 (header row)
      for (let rIdx = 1; rIdx < rows.length; rIdx += 1) {
        const cols = rows[rIdx];
        if (!Array.isArray(cols) || cols.length < 2) continue;

        const timestamp = String(cols[0] ?? '').trim();
        const identityCell = String(cols[1] ?? '').trim();
        const ratingCell = String(cols[2] ?? '').trim();
        const reviewCell = String(cols[4] ?? cols[3] ?? '').trim();

        if (!timestamp || !identityCell || !ratingCell) continue;
        if (reviewCell.length < MIN_REVIEW_TEXT_CHARS) continue;

        const { publicCodes, usernames } = extractDuckChessIdentitiesFromInput(identityCell);
        if (publicCodes.length === 0 && usernames.length === 0) continue;

        const submissionHash = await sha256Hex(
          `duckchess-gform-reward-v1:row_${rIdx}:${timestamp}`,
        );
        const outcome = await db.grantVoiceFromFormSubmission({
          publicCodes,
          usernames,
          submissionHash,
          voiceId,
        });
        if (outcome?.granted && outcome.userId) {
          grantedUserIds.push(outcome.userId);
        }
      }

      return {
        synced: true,
        rowsChecked: rows.length - 1,
        grantedUserIds,
      };
    } catch {
      return { synced: false, error: true, grantedUserIds: [] };
    } finally {
      clearTimeout(timeoutId);
      inFlightSyncPromise = null;
    }
  })();

  return inFlightSyncPromise;
}

export function resetGoogleFormSyncThrottleForTests() {
  lastSyncTimestampMs = 0;
  inFlightSyncPromise = null;
}
