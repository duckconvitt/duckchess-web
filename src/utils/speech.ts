import { useEffect, useState } from 'react';
import type { VoiceGender } from '@/shared/types';

export interface SpeakOptions {
  gender?: VoiceGender;
  rate?: number;            // default 1.0 for mahiru, 1.3 for standard
  volume?: number;          // 0..1 default 0.85
  muted?: boolean;          // default false
  force?: boolean;
  mood?: 'happy' | 'thinking' | 'warning' | 'celebrate';
  /**
   * When true, if an utterance is currently loading or speaking, do NOT interrupt
   * or cut off the active voice — instead queue this utterance in a 1-slot buffer
   * (latest wins) so it plays cleanly right after the current sentence finishes.
   */
  queueIfSpeaking?: boolean;
}

interface LivePreferences {
  gender: VoiceGender;
  rate: number;
  volume: number;
  muted: boolean;
  internalVoiceCode: string | null;
  voiceGrants: {
    mahiru: string | null;
    dopamine: string | null;
    aatrox: string | null;
    rem: string | null;
    luffy: string | null;
    doraemon: string | null;
  };
}

const DEFAULT_VOICE_RATE = 1.3;
const MAX_PREFETCH_CACHE = 180;
const MAX_CONCURRENT_PREFETCH = 2;

const speakingListeners = new Set<() => void>();
const prefetchedUrls = new Set<string>();
const prefetchQueue: string[] = [];
let activePrefetchCount = 0;

let sharedAudio: HTMLAudioElement | null = null;
let activeRequestId = 0;
let isSpeakingState = false;
let isAudioLoading = false;
let pendingQueuedSpeech: { text: string; opts: SpeakOptions } | null = null;
let activeCleanup: (() => void) | null = null;
let activeLoadWatchdog: ReturnType<typeof setTimeout> | null = null;
let activeSequenceNextHandler: (() => boolean) | null = null;

function clearLoadWatchdog(): void {
  if (activeLoadWatchdog !== null) {
    clearTimeout(activeLoadWatchdog);
    activeLoadWatchdog = null;
  }
}

export function isSpeechPlaying(): boolean {
  return isSpeakingState || isAudioLoading;
}

function flushQueuedSpeechIfAny(): void {
  if (!pendingQueuedSpeech) return;
  const next = pendingQueuedSpeech;
  pendingQueuedSpeech = null;
  speakVietnamese(next.text, { ...next.opts, queueIfSpeaking: false });
}

const livePrefs: LivePreferences = {
  gender: 'female',
  rate: DEFAULT_VOICE_RATE,
  volume: 0.85,
  muted: false,
  internalVoiceCode: null,
  voiceGrants: {
    mahiru: null,
    dopamine: null,
    aatrox: null,
    rem: null,
    luffy: null,
    doraemon: null,
  },
};

let lastLuffyCoachLaughMs = 0;

function shouldPrependLuffyCoachLaugh(
  cleanText: string,
  mood?: SpeakOptions['mood'],
): boolean {
  if (mood === 'warning') return false;
  if (/sai lầm|đáng tiếc|nguy hiểm|chưa phải|bỏ lỡ|coi chừng|cẩn thận/iu.test(cleanText)) {
    return false;
  }
  const isJoyfulMoment =
    mood === 'celebrate' ||
    /^(?:nước đi thiên tài|tuyệt đỉnh|xuất sắc|quá xuất sắc|chúc mừng|tuyệt vời)/iu.test(cleanText);
  if (!isJoyfulMoment) return false;
  const now = Date.now();
  if (now - lastLuffyCoachLaughMs < 38_000) return false;
  if (Math.random() < 0.34) {
    lastLuffyCoachLaughMs = now;
    return true;
  }
  return false;
}

export type ProtectedCoachAssetFile =
  | 'mahiru.png'
  | 'mahiru-avatar.png'
  | 'dopamine.png'
  | 'dopamine-avatar.png'
  | 'aatrox.png'
  | 'aatrox-avatar.png'
  | 'rem.png'
  | 'rem-avatar.png'
  | 'luffy.png'
  | 'luffy-avatar.png'
  | 'doraemon.png'
  | 'doraemon-avatar.png';

/**
 * Protected coach portrait endpoint — authenticated strictly via Same-Origin HttpOnly session
 * & expiring HttpOnly voice-grant cookies (NEVER exposes grant tokens in URL query strings).
 */
export function getProtectedCoachAssetUrl(
  fileName: ProtectedCoachAssetFile,
  _legacyUnused?: string | null,
): string {
  return `/api/voice/asset/${fileName}`;
}

function clampVolume(v: number): number {
  if (!Number.isFinite(v)) return 0.85;
  return Math.max(0, Math.min(1, v));
}

function clampRate(r: number): number {
  if (!Number.isFinite(r)) return DEFAULT_VOICE_RATE;
  return Math.max(0.8, Math.min(1.6, Math.round(r * 100) / 100));
}

function setSpeaking(next: boolean): void {
  if (isSpeakingState === next) return;
  isSpeakingState = next;
  speakingListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Ignore subscriber errors
    }
  });
}

function getSharedAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = 'auto';
    sharedAudio.addEventListener('playing', () => {
      isAudioLoading = false;
      setSpeaking(true);
    });
    sharedAudio.addEventListener('play', () => setSpeaking(true));
    sharedAudio.addEventListener('ended', () => {
      if (activeSequenceNextHandler && activeSequenceNextHandler()) {
        return;
      }
      isAudioLoading = false;
      setSpeaking(false);
      flushQueuedSpeechIfAny();
    });
    sharedAudio.addEventListener('pause', () => {
      if (sharedAudio && sharedAudio.ended) return;
      setSpeaking(false);
    });
  }
  return sharedAudio;
}

const FILE_SPOKEN_VI: Record<string, string> = {
  a: 'a',
  b: 'bê',
  c: 'xê',
  d: 'đê',
  e: 'e',
  f: 'ép',
  g: 'gờ',
  h: 'hát',
};

const RANK_SPOKEN_VI: Record<string, string> = {
  '1': 'một',
  '2': 'hai',
  '3': 'ba',
  '4': 'bốn',
  '5': 'năm',
  '6': 'sáu',
  '7': 'bảy',
  '8': 'tám',
};

const PIECE_SPOKEN_VI: Record<string, string> = {
  K: 'Vua',
  Q: 'Hậu',
  R: 'Xe',
  B: 'Tượng',
  N: 'Mã',
  V: 'Vua',
  H: 'Hậu',
  X: 'Xe',
  T: 'Tượng',
  M: 'Mã',
};

function squareToSpokenVi(file: string, rank: string): string {
  const f = FILE_SPOKEN_VI[file.toLowerCase()] ?? file;
  const r = RANK_SPOKEN_VI[rank] ?? rank;
  return `${f} ${r}`;
}

function checkSuffixToSpokenVi(mark?: string): string {
  if (mark === '#') return ' chiếu hết';
  if (mark === '+') return ' chiếu';
  return '';
}

export function cleanTextForVietnameseSpeech(raw: string): string {
  // 0a. Unwrap colored-bold UI tokens like {{#DC2626|tấn công mạnh}} -> tấn công mạnh
  let out = raw.replace(/\{\{#[0-9a-fA-F]{3,8}\|([^}]+)\}\}/g, '$1');

  // 0b. Strip parenthetical move-quality symbols like (!!), (!), (?), (??) so they don't split clauses mid-sentence
  out = out.replace(/\(\s*[!?]+\s*\)/g, '');

  // 1. Strip move-number prefixes right before SAN/coordinates (e.g. 1.e4, 3...g6, 2.Nf3)
  out = out.replace(
    /(^|[^A-Za-zÀ-ỹ0-9])\d+\.(?:\.\.)?\s*(?=(?:O-O|0-0|[KQRBNVHTMX]?[a-h1-8]?x?[a-h][1-8]))/g,
    '$1',
  );

  // 2. Square ranges like [a2-g8] or [f7]-[g7]
  out = out.replace(
    /\[([a-h])([1-8])\s*[-–→]\s*([a-h])([1-8])\]/g,
    (_, f1: string, r1: string, f2: string, r2: string) =>
      `${squareToSpokenVi(f1, r1)} tới ${squareToSpokenVi(f2, r2)}`,
  );

  // 3. Bracketed squares like [e4] or "ô [e4]" (prevent duplicate "ô ô")
  out = out.replace(
    /(?:(\bô)\s+)?\[([a-h])([1-8])\]/gi,
    (_, hasO: string | undefined, f: string, r: string) =>
      hasO ? `ô ${squareToSpokenVi(f, r)}` : squareToSpokenVi(f, r),
  );

  // 4. Castling (O-O-O / O-O / 0-0-0 / 0-0)
  out = out.replace(
    /\b(?:O-O-O|0-0-0)([+#])?[!?]*/g,
    (_, mark?: string) => `nhập thành cánh hậu${checkSuffixToSpokenVi(mark)}`,
  );
  out = out.replace(
    /\b(?:O-O|0-0)([+#])?[!?]*/g,
    (_, mark?: string) => `nhập thành cánh vua${checkSuffixToSpokenVi(mark)}`,
  );

  // 5. Piece SAN moves (case-sensitive piece prefix, e.g. Qa3, Qxf7#, Nf3, Nbd7, Rfe1, Mc7+, Xa8#)
  out = out.replace(
    /(^|[^A-Za-zÀ-ỹ0-9])([KQRBNVHTMX])([a-h]|[1-8])?(x)?([a-h])([1-8])(?:=([QRBNHXTM]))?([+#])?[!?]*(?![A-Za-zÀ-ỹ0-9])/g,
    (
      _,
      lead: string,
      piece: string,
      disambig: string | undefined,
      cap: string | undefined,
      f: string,
      r: string,
      promo: string | undefined,
      mark: string | undefined,
    ) => {
      const pName = PIECE_SPOKEN_VI[piece] ?? piece;
      const disambigSpoken = disambig
        ? ` ${FILE_SPOKEN_VI[disambig] ?? RANK_SPOKEN_VI[disambig] ?? disambig}`
        : '';
      const capSpoken = cap ? ' ăn' : '';
      const promoSpoken = promo ? ` phong ${PIECE_SPOKEN_VI[promo] ?? promo}` : '';
      return `${lead}${pName}${disambigSpoken}${capSpoken} ${squareToSpokenVi(f, r)}${promoSpoken}${checkSuffixToSpokenVi(mark)}`;
    },
  );

  // 6. Pawn captures & capture-promotions (e.g. exd5, cxd4, exd8=Q#)
  out = out.replace(
    /(^|[^A-Za-zÀ-ỹ0-9])([a-h])x([a-h])([1-8])(?:=([QRBNHXTM]))?([+#])?[!?]*(?![A-Za-zÀ-ỹ0-9])/g,
    (
      _,
      lead: string,
      f1: string,
      f2: string,
      r2: string,
      promo: string | undefined,
      mark: string | undefined,
    ) => {
      const f1Name = FILE_SPOKEN_VI[f1] ?? f1;
      const promoSpoken = promo ? ` phong ${PIECE_SPOKEN_VI[promo] ?? promo}` : '';
      return `${lead}Tốt ${f1Name} ăn ${squareToSpokenVi(f2, r2)}${promoSpoken}${checkSuffixToSpokenVi(mark)}`;
    },
  );

  // 7. Quiet pawn promotions (e.g. e8=Q+, a8=Q)
  out = out.replace(
    /(^|[^A-Za-zÀ-ỹ0-9])([a-h])([18])=([QRBNHXTM])([+#])?[!?]*(?![A-Za-zÀ-ỹ0-9])/g,
    (
      _,
      lead: string,
      f: string,
      r: string,
      promo: string,
      mark: string | undefined,
    ) =>
      `${lead}${squareToSpokenVi(f, r)} phong ${PIECE_SPOKEN_VI[promo] ?? promo}${checkSuffixToSpokenVi(mark)}`,
  );

  // 8. Standalone square coordinates (e.g. e4, g6, f7, d8#, b5?)
  out = out.replace(
    /(^|[^A-Za-zÀ-ỹ0-9])([a-h])([1-8])([+#])?[!?]*(?![A-Za-zÀ-ỹ0-9])/g,
    (_, lead: string, f: string, r: string, mark: string | undefined) =>
      `${lead}${squareToSpokenVi(f, r)}${checkSuffixToSpokenVi(mark)}`,
  );

  // 9. File references in Vietnamese chess phrases (e.g. "cột g", "cột mở d", "cột [e]")
  out = out.replace(
    /(cột(?:\s+mở|\s+nửa\s+mở)?)\s+\[?([a-h])\]?(?![A-Za-zÀ-ỹ0-9])/gi,
    (_, prefix: string, file: string) =>
      `${prefix} ${FILE_SPOKEN_VI[file.toLowerCase()] ?? file}`,
  );

  // 10. Negative score readout (e.g. "−1.5 điểm" -> "âm 1.5 điểm")
  out = out.replace(/[−-](\d+(?:[.,]\d+)?)\s*điểm/g, 'âm $1 điểm');

  // 11. Phonetic Vietnamese pronunciation for common chess loanwords & technical abbreviations
  const LOANWORD_PHONETICS: Array<[RegExp, string]> = [
    [/\bDuckChess\b/gi, 'đắc chét'],
    [/\bCaro-Kann\b/gi, 'ca rô can'],
    [/\bSicily\b/gi, 'xi xi li'],
    [/\bSicilia\b/gi, 'xi xi li a'],
    [/\bLondon\b/gi, 'luân đôn'],
    [/\bGambit\b/gi, 'gam bít'],
    [/\bBoss\b/gi, 'trùm cuối'],
    [/\bElo\b/gi, 'ê lô'],
    [/\bBot\b/gi, 'bót'],
    [/\bPro\b/gi, 'prô'],
    [/\bPGN\b/g, 'pi gi en'],
    [/\bFEN\b/g, 'phen'],
  ];
  for (const [pattern, spoken] of LOANWORD_PHONETICS) {
    out = out.replace(pattern, spoken);
  }

  return out
    .replace(/[*_`#~>|]/g, ' ')
    .replace(/[→➔➜]/g, ' tới ')
    .replace(/\s+/g, ' ')
    .trim();
}

function applyAudioPlaybackSettings(
  audio: HTMLAudioElement,
  url: string,
  rate: number,
  volume: number,
  muted: boolean,
): void {
  audio.src = url;
  audio.volume = muted ? 0 : volume;
  const anyAudio = audio as HTMLAudioElement & {
    preservesPitch?: boolean;
    mozPreservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
  };
  if ('preservesPitch' in anyAudio) anyAudio.preservesPitch = true;
  if ('mozPreservesPitch' in anyAudio) anyAudio.mozPreservesPitch = true;
  if ('webkitPreservesPitch' in anyAudio) anyAudio.webkitPreservesPitch = true;
  audio.playbackRate = rate;
}

function buildTtsUrl(
  cleanText: string,
  gender: VoiceGender,
  prefetch = false,
  mood?: SpeakOptions['mood'],
): string {
  let base = `/api/tts?text=${encodeURIComponent(cleanText)}&gender=${encodeURIComponent(gender)}`;
  if (mood) {
    base += `&mood=${encodeURIComponent(mood)}`;
  }
  return prefetch ? `${base}&prefetch=1` : base;
}

function isCustomPackVoice(gender: VoiceGender): boolean {
  return (
    gender === 'mahiru' ||
    gender === 'dopamine' ||
    gender === 'aatrox' ||
    gender === 'rem' ||
    gender === 'luffy' ||
    gender === 'doraemon'
  );
}

function selectVietnameseBrowserVoice(gender: VoiceGender): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  const viVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('vi'));
  if (viVoices.length === 0) return null;

  const genderPattern =
    gender === 'male'
      ? /(nam|minh|male|man|boy)/i
      : /(hoai|my|linh|mai|an|female|woman|girl)/i;

  return viVoices.find((v) => genderPattern.test(v.name)) ?? viVoices[0];
}

function fallbackBrowserSpeech(
  cleanText: string,
  opts: { gender: VoiceGender; rate: number; volume: number; muted: boolean },
  requestId: number,
): void {
  if (requestId !== activeRequestId) return;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    isAudioLoading = false;
    setSpeaking(false);
    flushQueuedSpeechIfAny();
    return;
  }
  if (opts.muted || opts.volume <= 0.001) {
    isAudioLoading = false;
    setSpeaking(false);
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'vi-VN';
    utterance.rate = opts.rate;
    utterance.volume = opts.muted ? 0 : opts.volume;
    utterance.pitch = opts.gender === 'male' ? 0.88 : 1.08;

    const matchedVoice = selectVietnameseBrowserVoice(opts.gender);
    if (!matchedVoice) {
      // Never speak Vietnamese text through an English default OS voice (e.g. Microsoft David)!
      isAudioLoading = false;
      setSpeaking(false);
      flushQueuedSpeechIfAny();
      return;
    }
    utterance.voice = matchedVoice;

    const utteranceWatchdog = setTimeout(() => {
      if (requestId === activeRequestId) {
        isAudioLoading = false;
        setSpeaking(false);
        flushQueuedSpeechIfAny();
      }
    }, 15000);

    utterance.onstart = () => {
      if (requestId === activeRequestId) {
        isAudioLoading = false;
        setSpeaking(true);
      }
    };
    utterance.onend = () => {
      clearTimeout(utteranceWatchdog);
      if (requestId === activeRequestId) {
        isAudioLoading = false;
        setSpeaking(false);
        flushQueuedSpeechIfAny();
      }
    };
    utterance.onerror = () => {
      clearTimeout(utteranceWatchdog);
      if (requestId === activeRequestId) {
        isAudioLoading = false;
        setSpeaking(false);
        flushQueuedSpeechIfAny();
      }
    };

    isAudioLoading = false;
    window.speechSynthesis.speak(utterance);
  } catch {
    isAudioLoading = false;
    setSpeaking(false);
    flushQueuedSpeechIfAny();
  }
}

export function stopSpeech(): void {
  activeRequestId += 1;
  clearLoadWatchdog();
  isAudioLoading = false;
  pendingQueuedSpeech = null;
  activeSequenceNextHandler = null;

  if (activeCleanup) {
    try {
      activeCleanup();
    } catch {
      // Ignore
    }
    activeCleanup = null;
  }

  if (sharedAudio) {
    try {
      sharedAudio.pause();
      sharedAudio.removeAttribute('src');
      sharedAudio.load();
    } catch {
      // Ignore media stop errors
    }
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser speech cancel errors
    }
  }

  setSpeaking(false);
}

/** Backwards-compatible alias for existing callers */
export const stopSpeaking = stopSpeech;

export function syncSpeechPreferences(
  prefs: Partial<Pick<SpeakOptions, 'gender' | 'rate' | 'volume' | 'muted'>> & {
    internalVoiceCode?: string | null;
    voiceGrants?: Partial<
      Record<'mahiru' | 'dopamine' | 'aatrox' | 'rem' | 'luffy' | 'doraemon', string | null>
    >;
  },
): void {
  if (prefs.internalVoiceCode !== undefined) {
    livePrefs.internalVoiceCode = prefs.internalVoiceCode;
  }
  if (prefs.voiceGrants) {
    if (prefs.voiceGrants.mahiru !== undefined) {
      livePrefs.voiceGrants.mahiru = prefs.voiceGrants.mahiru;
    }
    if (prefs.voiceGrants.dopamine !== undefined) {
      livePrefs.voiceGrants.dopamine = prefs.voiceGrants.dopamine;
    }
    if (prefs.voiceGrants.aatrox !== undefined) {
      livePrefs.voiceGrants.aatrox = prefs.voiceGrants.aatrox;
    }
    if (prefs.voiceGrants.rem !== undefined) {
      livePrefs.voiceGrants.rem = prefs.voiceGrants.rem;
    }
    if (prefs.voiceGrants.luffy !== undefined) {
      livePrefs.voiceGrants.luffy = prefs.voiceGrants.luffy;
    }
    if (prefs.voiceGrants.doraemon !== undefined) {
      livePrefs.voiceGrants.doraemon = prefs.voiceGrants.doraemon;
    }
  }
  if (
    prefs.gender === 'male' ||
    prefs.gender === 'female' ||
    prefs.gender === 'mahiru' ||
    prefs.gender === 'dopamine' ||
    prefs.gender === 'aatrox' ||
    prefs.gender === 'rem' ||
    prefs.gender === 'luffy' ||
    prefs.gender === 'doraemon'
  ) {
    livePrefs.gender = prefs.gender;
  }
  if (typeof prefs.rate === 'number') {
    livePrefs.rate = clampRate(prefs.rate);
    if (sharedAudio) {
      try {
        sharedAudio.playbackRate = livePrefs.rate;
      } catch {
        // Ignore
      }
    }
  }
  if (typeof prefs.volume === 'number') {
    livePrefs.volume = clampVolume(prefs.volume);
  }
  if (typeof prefs.muted === 'boolean') {
    livePrefs.muted = prefs.muted;
  }
}

export function updateLiveSpeechVolume(volume: number, muted: boolean): void {
  const clamped = clampVolume(volume);
  livePrefs.volume = clamped;
  livePrefs.muted = muted;

  const effectiveVolume = muted ? 0 : clamped;
  if (sharedAudio) {
    try {
      sharedAudio.volume = effectiveVolume;
    } catch {
      // Ignore volume assignment errors
    }
  }

  if ((muted || clamped <= 0.001) && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
        if (!sharedAudio || sharedAudio.paused) {
          setSpeaking(false);
        }
      }
    } catch {
      // Ignore
    }
  }
}

function drainPrefetchQueue(): void {
  if (typeof fetch !== 'function') return;
  while (activePrefetchCount < MAX_CONCURRENT_PREFETCH && prefetchQueue.length > 0) {
    const url = prefetchQueue.shift();
    if (!url) continue;
    activePrefetchCount += 1;
    fetch(url, { credentials: 'same-origin', priority: 'low' as RequestPriority })
      .then((res) => (res.ok ? res.arrayBuffer() : undefined))
      .catch(() => {
        prefetchedUrls.delete(url);
      })
      .finally(() => {
        activePrefetchCount = Math.max(0, activePrefetchCount - 1);
        drainPrefetchQueue();
      });
  }
}

/**
 * Silently warms both server `.tts_cache/` and browser HTTP cache for upcoming
 * lesson / quiz / sparring phrases so playback starts in < 20ms when shown.
 */
export function prefetchVietnameseTts(
  texts: Array<string | undefined | null>,
  opts?: Pick<SpeakOptions, 'gender' | 'rate' | 'muted'>,
): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  const muted = typeof opts?.muted === 'boolean' ? opts.muted : livePrefs.muted;
  if (muted) return;

  const gender: VoiceGender = opts?.gender ?? livePrefs.gender ?? 'female';

  for (const raw of texts) {
    if (!raw) continue;
    const clean = cleanTextForVietnameseSpeech(raw);
    if (!clean) continue;
    const url = buildTtsUrl(clean, gender, true);
    if (prefetchedUrls.has(url)) continue;

    if (prefetchedUrls.size >= MAX_PREFETCH_CACHE) {
      const oldest = prefetchedUrls.values().next().value;
      if (oldest) prefetchedUrls.delete(oldest);
    }
    prefetchedUrls.add(url);
    prefetchQueue.push(url);
  }

  drainPrefetchQueue();
}

export function speakVietnamese(
  text: string,
  enabledOrOptions?: boolean | SpeakOptions,
): void {
  if (typeof window === 'undefined') return;

  if (enabledOrOptions === false) {
    stopSpeech();
    return;
  }

  const opts: SpeakOptions =
    typeof enabledOrOptions === 'object' && enabledOrOptions !== null
      ? enabledOrOptions
      : {};

  const gender: VoiceGender = opts.gender ?? livePrefs.gender ?? 'female';
  const rate = clampRate(opts.rate ?? livePrefs.rate ?? DEFAULT_VOICE_RATE);
  const volume = clampVolume(opts.volume ?? livePrefs.volume ?? 0.85);
  const muted =
    typeof opts.muted === 'boolean'
      ? opts.muted
      : opts.force
        ? false
        : livePrefs.muted;

  if (muted || volume <= 0.001) {
    stopSpeech();
    return;
  }

  const clean = cleanTextForVietnameseSpeech(text);
  if (!clean) {
    if (!opts.queueIfSpeaking) stopSpeech();
    return;
  }

  // Protect active commentary from getting cut off when subsequent moves happen rapidly
  if (opts.queueIfSpeaking && !opts.force && isSpeechPlaying()) {
    pendingQueuedSpeech = {
      text,
      opts: { ...opts, queueIfSpeaking: false },
    };
    // Pre-warm the queued phrase immediately so it starts in <20ms once current audio ends!
    prefetchVietnameseTts([text], { gender, rate, muted: false });
    return;
  }

  // Cancel current audio/speech immediately
  stopSpeech();
  const requestId = activeRequestId;
  isAudioLoading = true;

  const audio = getSharedAudio();
  if (!audio) {
    fallbackBrowserSpeech(clean, { gender, rate, volume, muted }, requestId);
    return;
  }

  // Deliver a single seamless MP3 stream per utterance (with optional Luffy "Shishishishi!" stinger on joyful lines)
  const withLuffyStinger =
    gender === 'luffy' && shouldPrependLuffyCoachLaugh(clean, opts.mood);
  const directStreamUrls = withLuffyStinger
    ? ['/assets/bosses/luffy/sfx/laugh_shishishi.mp3', buildTtsUrl(clean, gender, false, opts.mood)]
    : [buildTtsUrl(clean, gender, false, opts.mood)];
  const chunks = directStreamUrls;
  const firstUrl = directStreamUrls[0];
  prefetchedUrls.add(directStreamUrls[directStreamUrls.length - 1]);

  const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const createdBlobUrls: string[] = [];
  const preloadedNextUrls: Array<Promise<string>> = [];

  if (chunks.length > 1 && typeof fetch === 'function' && typeof URL.createObjectURL === 'function') {
    for (let i = 1; i < chunks.length; i += 1) {
      const chunkUrl = chunks[i];
      prefetchedUrls.add(chunkUrl);
      const p = fetch(
        chunkUrl,
        abortCtrl
          ? { credentials: 'same-origin', signal: abortCtrl.signal }
          : { credentials: 'same-origin' },
      )
        .then(async (res) => {
          if (!res.ok) return chunkUrl;
          const blob = await res.blob();
          if (requestId !== activeRequestId) return chunkUrl;
          const bUrl = URL.createObjectURL(blob);
          createdBlobUrls.push(bUrl);
          return bUrl;
        })
        .catch(() => chunkUrl);
      preloadedNextUrls.push(p);
    }
  }

  let chunkIdx = 0;
  let settled = false;

  const revokeAllBlobs = () => {
    while (createdBlobUrls.length > 0) {
      const u = createdBlobUrls.pop();
      if (u) {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      }
    }
  };

  const cleanupListeners = () => {
    clearLoadWatchdog();
    audio.removeEventListener('error', onError);
    audio.removeEventListener('playing', onPlaying);
  };

  const fullAbortCleanup = () => {
    cleanupListeners();
    activeSequenceNextHandler = null;
    if (abortCtrl) {
      try {
        abortCtrl.abort();
      } catch {
        // ignore
      }
    }
    revokeAllBlobs();
  };

  const onPlaying = () => {
    settled = true;
    isAudioLoading = false;
    clearLoadWatchdog();
    if (requestId === activeRequestId) {
      setSpeaking(true);
    }
  };

  const onError = () => {
    if (settled && chunkIdx > 0) {
      fullAbortCleanup();
      if (requestId === activeRequestId) {
        setSpeaking(false);
        flushQueuedSpeechIfAny();
      }
      return;
    }
    if (settled) return;
    settled = true;
    isAudioLoading = false;
    fullAbortCleanup();
    if (requestId !== activeRequestId) return;
    setSpeaking(false);
    // Custom pre-recorded voices MUST stay strictly silent when a phrase is not in the voice pack
    if (isCustomPackVoice(gender)) {
      flushQueuedSpeechIfAny();
      return;
    }
    fallbackBrowserSpeech(clean, { gender, rate, volume, muted }, requestId);
  };

  if (chunks.length > 1) {
    activeSequenceNextHandler = () => {
      if (requestId !== activeRequestId) return false;
      const nextIndex = chunkIdx + 1;
      if (nextIndex >= chunks.length) {
        fullAbortCleanup();
        return false;
      }
      chunkIdx = nextIndex;
      const preloadPromise = preloadedNextUrls[nextIndex - 1];
      const fallbackDirectUrl = chunks[nextIndex];

      if (preloadPromise) {
        void preloadPromise.then((resolvedUrl) => {
          if (requestId !== activeRequestId) return;
          applyAudioPlaybackSettings(
            audio,
            resolvedUrl,
            livePrefs.rate,
            livePrefs.volume,
            livePrefs.muted,
          );
          const p = audio.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {
              if (requestId === activeRequestId) {
                fullAbortCleanup();
                setSpeaking(false);
                flushQueuedSpeechIfAny();
              }
            });
          }
        });
      } else {
        applyAudioPlaybackSettings(
          audio,
          fallbackDirectUrl,
          livePrefs.rate,
          livePrefs.volume,
          livePrefs.muted,
        );
        void audio.play();
      }
      return true;
    };
  } else {
    activeSequenceNextHandler = null;
  }

  audio.addEventListener('error', onError);
  audio.addEventListener('playing', onPlaying);
  activeCleanup = fullAbortCleanup;

  // Guard against hung network / silent autoplay stalls so isAudioLoading can never stick true
  const watchdogMs = isCustomPackVoice(gender) ? 4500 : 6500;
  activeLoadWatchdog = setTimeout(() => {
    if (!settled && requestId === activeRequestId && isAudioLoading) {
      onError();
    }
  }, watchdogMs);

  applyAudioPlaybackSettings(audio, firstUrl, rate, volume, muted);

  const playPromise = audio.play();
  if (playPromise && typeof playPromise.then === 'function') {
    playPromise.catch((err: unknown) => {
      if (settled || requestId !== activeRequestId) return;

      // Browser autoplay gate on fresh page load (before any user click/key gesture):
      // keep the audio ready and trigger playback automatically on the user's very first interaction!
      const errName =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name?: unknown }).name)
          : '';
      if (errName === 'NotAllowedError' && typeof window !== 'undefined') {
        isAudioLoading = false;
        const resumeOnFirstGesture = () => {
          window.removeEventListener('pointerdown', resumeOnFirstGesture);
          window.removeEventListener('click', resumeOnFirstGesture);
          window.removeEventListener('keydown', resumeOnFirstGesture);
          setTimeout(() => {
            if (requestId !== activeRequestId || livePrefs.muted || livePrefs.volume <= 0.001) {
              return;
            }
            // Rebuild URL with livePrefs.gender so an F5 autoplay resume always uses the user's unlocked voice!
            const resumeUrl = buildTtsUrl(clean, livePrefs.gender, false, opts.mood);
            applyAudioPlaybackSettings(
              audio,
              resumeUrl,
              livePrefs.rate,
              livePrefs.volume,
              livePrefs.muted,
            );
            audio.load();
            const retry = audio.play();
            if (retry && typeof retry.catch === 'function') {
              retry.catch(() => {
                if (!settled && requestId === activeRequestId) {
                  settled = true;
                  isAudioLoading = false;
                  fullAbortCleanup();
                  setSpeaking(false);
                  flushQueuedSpeechIfAny();
                }
              });
            }
          }, 0);
        };
        window.addEventListener('pointerdown', resumeOnFirstGesture, { once: true });
        window.addEventListener('click', resumeOnFirstGesture, { once: true });
        window.addEventListener('keydown', resumeOnFirstGesture, { once: true });
        const prevCleanup = activeCleanup;
        activeCleanup = () => {
          window.removeEventListener('pointerdown', resumeOnFirstGesture);
          window.removeEventListener('click', resumeOnFirstGesture);
          window.removeEventListener('keydown', resumeOnFirstGesture);
          prevCleanup?.();
        };
        return;
      }

      settled = true;
      isAudioLoading = false;
      fullAbortCleanup();
      setSpeaking(false);
      if (isCustomPackVoice(gender)) {
        flushQueuedSpeechIfAny();
        return;
      }
      fallbackBrowserSpeech(clean, { gender, rate, volume, muted }, requestId);
    });
  }
}

export function useIsSpeaking(): boolean {
  const [speaking, setLocalSpeaking] = useState<boolean>(isSpeakingState);

  useEffect(() => {
    const sync = () => setLocalSpeaking(isSpeakingState);
    speakingListeners.add(sync);
    sync();
    return () => {
      speakingListeners.delete(sync);
    };
  }, []);

  return speaking;
}
