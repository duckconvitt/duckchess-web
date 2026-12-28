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
 * Security Hardening (Round 1):
 *   1. Server-enforced >= 60,000 ms cooldown (client `?syncForm=1` or `force` can NEVER bypass server cooldown).
 *   2. Streamed CSV download bounded strictly to <= 524,288 bytes (512 KB).
 *   3. Inspects at most the last 100 submission rows per sync (`O(1)` bounded D1 reads).
 *   4. Content-normalized SHA-256 `submissionHash` (independent of row index `rIdx`).
 */

export const SYNC_COOLDOWN_MS = 60_000;
export const MAX_CSV_BYTES = 524_288; // 512 KB strict stream cap
export const MAX_RECENT_ROWS = 100;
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
 * Reads an HTTP response body stream with a hard byte ceiling (`<= maxBytes`).
 * Aborts immediately as soon as cumulative bytes exceed `maxBytes`.
 */
async function readCsvStreamWithByteLimit(res, maxBytes = MAX_CSV_BYTES) {
  const declaredLen = Number(res.headers?.get?.('content-length') || 0);
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    try {
      await res.body?.cancel?.();
    } catch {
      // ignore
    }
    const err = new Error('CSV response exceeds maximum allowed size (512 KB).');
    err.code = 'CSV_TOO_LARGE';
    throw err;
  }

  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
      totalBytes += chunk.byteLength;
      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
        const err = new Error('CSV stream exceeded maximum allowed size (512 KB).');
        err.code = 'CSV_TOO_LARGE';
        throw err;
      }
      chunks.push(chunk);
    }
    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    return new TextDecoder('utf-8').decode(merged);
  }

  const fallbackText = await res.text();
  if (new TextEncoder().encode(fallbackText).byteLength > maxBytes) {
    const err = new Error('CSV body exceeded maximum allowed size (512 KB).');
    err.code = 'CSV_TOO_LARGE';
    throw err;
  }
  return fallbackText;
}

/**
 * Computes a deterministic content-based SHA-256 hash for a form submission without using row index.
 */
export async function computeFormSubmissionHash({
  timestamp,
  publicCodes = [],
  usernames = [],
  ratingCell = '',
  reviewCell = '',
}) {
  const normTs = String(timestamp ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  const normIdentities = [
    ...publicCodes.map((c) => String(c).trim().toUpperCase()).sort(),
    ...usernames.map((u) => String(u).trim().toLowerCase()).sort(),
  ].join(',');
  const normRating = String(ratingCell ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  const normReview = String(reviewCell ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .slice(0, 240);

  return sha256Hex(
    `duckchess-gform-reward-v2:${normTs}|${normIdentities}|${normRating}|${normReview}`,
  );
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
 * Server cooldown (`SYNC_COOLDOWN_MS >= 60_000`) is strictly enforced regardless of caller flags.
 */
export async function syncGoogleFormVoiceRewards({
  db,
  csvUrl,
  fetchImpl = globalThis.fetch,
  voiceId = 'mahiru',
  nowMs = Date.now(),
} = {}) {
  const cleanUrl = String(csvUrl ?? '').trim();
  if (
    !cleanUrl ||
    !db ||
    typeof db.grantVoiceFromFormSubmission !== 'function' ||
    typeof fetchImpl !== 'function'
  ) {
    return { synced: false, grantedUserIds: [] };
  }

  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  if (lastSyncTimestampMs > 0 && now - lastSyncTimestampMs < SYNC_COOLDOWN_MS) {
    return { synced: false, throttled: true, grantedUserIds: [] };
  }

  if (inFlightSyncPromise) {
    return inFlightSyncPromise;
  }

  // Latch cooldown timestamp immediately so oversized/failing upstream CSVs cannot be hammered
  lastSyncTimestampMs = now;

  inFlightSyncPromise = (async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const sep = cleanUrl.includes('?') ? '&' : '?';
      const bustUrl = `${cleanUrl}${sep}_cb=${Math.floor(now / 1000)}`;
      const res = await fetchImpl(bustUrl, {
        method: 'GET',
        headers: { Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.8' },
        signal: controller.signal,
      });
      if (!res.ok) {
        return { synced: false, status: res.status, grantedUserIds: [] };
      }

      const csvText = await readCsvStreamWithByteLimit(res, MAX_CSV_BYTES);

      const rows = parseGoogleSheetCsvRows(csvText);
      if (rows.length <= 1) {
        return { synced: true, rowsChecked: 0, grantedUserIds: [] };
      }

      // Skip row 0 (header row) and inspect at most the last 100 submission rows
      const dataRows = rows.slice(1);
      const recentRows =
        dataRows.length > MAX_RECENT_ROWS ? dataRows.slice(-MAX_RECENT_ROWS) : dataRows;

      const grantedUserIds = [];
      for (const cols of recentRows) {
        if (!Array.isArray(cols) || cols.length < 2) continue;

        const timestamp = String(cols[0] ?? '').trim();
        const identityCell = String(cols[1] ?? '').trim();
        const ratingCell = String(cols[2] ?? '').trim();
        const reviewCell = String(cols[4] ?? cols[3] ?? '').trim();

        if (!timestamp || !identityCell || !ratingCell) continue;
        if (reviewCell.length < MIN_REVIEW_TEXT_CHARS) continue;

        const { publicCodes, usernames } = extractDuckChessIdentitiesFromInput(identityCell);
        if (publicCodes.length === 0 && usernames.length === 0) continue;

        const submissionHash = await computeFormSubmissionHash({
          timestamp,
          publicCodes,
          usernames,
          ratingCell,
          reviewCell,
        });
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
        rowsChecked: recentRows.length,
        grantedUserIds,
      };
    } catch (err) {
      if (err?.code === 'CSV_TOO_LARGE') {
        try {
          controller.abort();
        } catch {
          // ignore
        }
        return { synced: false, error: true, tooLarge: true, grantedUserIds: [] };
      }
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
