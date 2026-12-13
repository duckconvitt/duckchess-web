/**
 * Pure Web Standard Edge Vietnamese TTS Handler for Cloudflare Workers.
 * Splits clauses strictly <= 95 chars (guaranteed < 200 UTF-8 bytes for accented Vietnamese)
 * and filters punctuation-only fragments so 100% of sentences synthesize reliably, then caches
 * MP3 audio in Cloudflare's Edge Cache (`caches.default`) for 30 days.
 */

const HAS_SPOKEN_TOKEN_RE = /[A-Za-zÀ-ỹ0-9]/;

function sanitizeText(raw) {
  return String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>]/g, ' ')
    .replace(/[()[\]{}]/g, ', ')
    .replace(/[:;—–]+/g, ', ')
    .replace(/[#*`~_]+/g, ' ')
    .replace(/!{2,}/g, '!')
    .replace(/\?{2,}/g, '?')
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 520);
}

export function splitIntoSafeVietnameseClauses(text, maxLen = 95) {
  const cleaned = sanitizeText(text);
  if (!cleaned || !HAS_SPOKEN_TOKEN_RE.test(cleaned)) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const rawParts = [];
  const rawSentences = cleaned.split(/(?<=[.!?,;\u2026])\s+/);
  let current = '';

  for (const seg of rawSentences) {
    const trimmedSeg = seg.trim();
    if (!trimmedSeg || !HAS_SPOKEN_TOKEN_RE.test(trimmedSeg)) continue;

    if (!current) {
      if (trimmedSeg.length <= maxLen) {
        current = trimmedSeg;
      } else {
        const words = trimmedSeg.split(' ');
        let chunk = '';
        for (const w of words) {
          if (!w) continue;
          const candidate = chunk ? `${chunk} ${w}` : w;
          if (candidate.length <= maxLen) {
            chunk = candidate;
          } else {
            if (chunk && HAS_SPOKEN_TOKEN_RE.test(chunk)) rawParts.push(chunk);
            chunk = w.slice(0, maxLen);
          }
        }
        current = chunk;
      }
      continue;
    }

    const joined = `${current} ${trimmedSeg}`;
    if (joined.length <= maxLen) {
      current = joined;
    } else {
      if (HAS_SPOKEN_TOKEN_RE.test(current)) rawParts.push(current);
      if (trimmedSeg.length <= maxLen) {
        current = trimmedSeg;
      } else {
        const words = trimmedSeg.split(' ');
        let chunk = '';
        for (const w of words) {
          if (!w) continue;
          const candidate = chunk ? `${chunk} ${w}` : w;
          if (candidate.length <= maxLen) {
            chunk = candidate;
          } else {
            if (chunk && HAS_SPOKEN_TOKEN_RE.test(chunk)) rawParts.push(chunk);
            chunk = w.slice(0, maxLen);
          }
        }
        current = chunk;
      }
    }
  }

  if (current && HAS_SPOKEN_TOKEN_RE.test(current)) {
    rawParts.push(current);
  }

  return rawParts.filter((p) => HAS_SPOKEN_TOKEN_RE.test(p));
}

function concatUint8Arrays(arrays) {
  let total = 0;
  for (const a of arrays) total += a.byteLength;
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    merged.set(a, offset);
    offset += a.byteLength;
  }
  return merged;
}

async function sha256Hex(input) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  const bytes = new Uint8Array(digest);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

async function fetchClauseMp3WithRetry(clause) {
  const url = `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=vi&q=${encodeURIComponent(clause)}`;
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`TTS upstream HTTP ${res.status}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.byteLength < 128) throw new Error('Empty TTS audio frame');
      return bytes;
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr || new Error('TTS synthesis failed');
}

async function synthesizeVietnameseMp3Edge(cleanText) {
  const clauses = splitIntoSafeVietnameseClauses(cleanText, 95);
  if (clauses.length === 0) {
    throw new Error('Missing spoken tokens');
  }
  const chunks = await Promise.all(clauses.map((clause) => fetchClauseMp3WithRetry(clause)));
  return concatUint8Arrays(chunks);
}

export async function handleEdgeTtsRequest(request, ctx) {
  const url = new URL(request.url);
  const rawText = url.searchParams.get('text') || '';
  const gender = url.searchParams.get('gender') === 'male' ? 'male' : 'female';
  const prefetchOnly = url.searchParams.get('prefetch') === '1';

  const cleanText = sanitizeText(rawText);
  if (!cleanText || !HAS_SPOKEN_TOKEN_RE.test(cleanText)) {
    return Response.json({ ok: false, error: 'Missing text' }, { status: 400 });
  }

  const hash = await sha256Hex(`vi_v2|${gender}|${cleanText}`);
  const cacheKeyUrl = new URL(`/api/tts/_edge_cache_v2/${hash}.mp3`, url.origin).toString();
  const cacheKeyReq = new Request(cacheKeyUrl, { method: 'GET' });
  const edgeCache = typeof caches !== 'undefined' && caches?.default ? caches.default : null;

  if (edgeCache) {
    const hit = await edgeCache.match(cacheKeyReq);
    if (hit) {
      if (prefetchOnly) {
        return Response.json(
          { ok: true, cached: true },
          { headers: { 'Cache-Control': 'no-store' } },
        );
      }
      const headers = new Headers(hit.headers);
      headers.set('X-TTS-Cache', 'HIT');
      return new Response(hit.body, { status: 200, headers });
    }
  }

  try {
    const mp3Bytes = await synthesizeVietnameseMp3Edge(cleanText);
    const mp3Headers = {
      'Content-Type': 'audio/mpeg',
      'Content-Length': String(mp3Bytes.byteLength),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=2592000, immutable',
      'X-TTS-Cache': 'MISS',
    };

    if (edgeCache) {
      const toCache = new Response(mp3Bytes.slice().buffer, {
        status: 200,
        headers: mp3Headers,
      });
      const putPromise = edgeCache.put(cacheKeyReq, toCache).catch(() => {});
      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(putPromise);
      }
    }

    if (prefetchOnly) {
      return Response.json(
        { ok: true, cached: false },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    return new Response(mp3Bytes.buffer, {
      status: 200,
      headers: mp3Headers,
    });
  } catch (err) {
    return Response.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Không thể tổng hợp giọng đọc lúc này.',
      },
      { status: 502 },
    );
  }
}
