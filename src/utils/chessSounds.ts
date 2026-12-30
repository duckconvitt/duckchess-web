import { STORAGE_KEYS } from '@/shared/constants';

export type SoundKind =
  | 'move'
  | 'capture'
  | 'castle'
  | 'check'
  | 'promote'
  | 'gameStart'
  | 'victory'
  | 'defeat'
  | 'lowTime'
  | 'success'
  | 'wrong'
  | 'pawnHop';

export type ChessSoundKind = SoundKind;

let sharedCtx: AudioContext | null = null;
let cachedCtx: AudioContext | null = null;
const bufferCache = new Map<SoundKind, AudioBuffer>();
let boardSfxMutedMem: boolean | null = null;
let activeSpawnCascadeSource: AudioBufferSourceNode | null = null;

export function isBoardSfxMuted(): boolean {
  if (boardSfxMutedMem !== null) return boardSfxMutedMem;
  try {
    if (typeof localStorage !== 'undefined') {
      boardSfxMutedMem = localStorage.getItem(STORAGE_KEYS.BOARD_SFX_MUTED) === '1';
      return boardSfxMutedMem;
    }
  } catch {
    // Ignore storage read errors
  }
  return false;
}

export function setBoardSfxMuted(muted: boolean): void {
  boardSfxMutedMem = Boolean(muted);
  try {
    if (typeof localStorage !== 'undefined') {
      if (muted) {
        localStorage.setItem(STORAGE_KEYS.BOARD_SFX_MUTED, '1');
      } else {
        localStorage.removeItem(STORAGE_KEYS.BOARD_SFX_MUTED);
      }
    }
  } catch {
    // Ignore storage write errors
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

/** Deterministic PRNG for consistent, organic wood transient noise */
function createNoiseGen(seed = 1337): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

/** Simple 2-pole resonant bandpass filter helper */
function createBandpass(centerHz: number, q: number, sampleRate: number) {
  const omega = (2 * Math.PI * centerHz) / sampleRate;
  const sinW = Math.sin(omega);
  const cosW = Math.cos(omega);
  const alpha = sinW / (2 * q);

  const b0 = alpha;
  const b1 = 0;
  const b2 = -alpha;
  const a0 = 1 + alpha;
  const a1 = -2 * cosW;
  const a2 = 1 - alpha;

  const nb0 = b0 / a0;
  const nb1 = b1 / a0;
  const nb2 = b2 / a0;
  const na1 = a1 / a0;
  const na2 = a2 / a0;

  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;

  return (x: number): number => {
    const y = nb0 * x + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

/** Synthesize a single warm wooden chess piece impact into target array at offsetSec */
function addWoodTok(
  data: Float32Array,
  sampleRate: number,
  offsetSec: number,
  opts: {
    durationSec: number;
    noiseFreqHz: number;
    noiseQ: number;
    noiseAmp: number;
    bodyStartHz: number;
    bodyEndHz: number;
    bodyAmp: number;
    bodyDecay: number;
    overtoneHz: number;
    overtoneAmp: number;
    seed: number;
  },
): void {
  const startIdx = Math.max(0, Math.floor(offsetSec * sampleRate));
  const length = Math.floor(opts.durationSec * sampleRate);
  const rand = createNoiseGen(opts.seed);
  const bp = createBandpass(opts.noiseFreqHz, opts.noiseQ, sampleRate);
  const lowBp = createBandpass(opts.bodyStartHz * 1.15, 1.4, sampleRate);

  let phaseBody = 0;
  let phaseOvertone = 0;
  let phaseSub = 0;

  for (let i = 0; i < length; i++) {
    const idx = startIdx + i;
    if (idx >= data.length) break;

    const t = i / sampleRate;
    const progress = t / opts.durationSec;

    // Fast anti-click 0.8ms attack ramp
    const attack = Math.min(1, t / 0.0008);
    // Crisp contact noise burst (decays within ~12ms)
    const rawNoise = rand();
    const clickEnv = Math.exp(-t * 175);
    const filteredClick = bp(rawNoise) * clickEnv * opts.noiseAmp;
    const woodyNoise = lowBp(rawNoise) * Math.exp(-t * 78) * (opts.noiseAmp * 0.45);

    // Pitch-dropping hollow wood body thump
    const freqBody =
      opts.bodyEndHz + (opts.bodyStartHz - opts.bodyEndHz) * Math.exp(-t * 58);
    phaseBody += (2 * Math.PI * freqBody) / sampleRate;
    const bodyEnv = Math.exp(-t * opts.bodyDecay);
    const body = Math.sin(phaseBody) * bodyEnv * opts.bodyAmp;

    // Secondary hollow wood resonance
    const overtoneFreq = opts.overtoneHz * (1 - 0.18 * progress);
    phaseOvertone += (2 * Math.PI * overtoneFreq) / sampleRate;
    const overtone = Math.sin(phaseOvertone) * Math.exp(-t * (opts.bodyDecay * 1.65)) * opts.overtoneAmp;

    // Subtle board table resonance
    phaseSub += (2 * Math.PI * (opts.bodyEndHz * 0.92)) / sampleRate;
    const sub = Math.sin(phaseSub) * Math.exp(-t * 36) * (opts.bodyAmp * 0.3);

    data[idx] += (filteredClick + woodyNoise + body + overtone + sub) * attack;
  }
}

function finalizeBuffer(ctx: AudioContext, data: Float32Array, masterGain = 0.85): AudioBuffer {
  const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  const fadeOutSamples = Math.min(Math.floor(ctx.sampleRate * 0.006), data.length);

  for (let i = 0; i < data.length; i++) {
    let sample = Math.tanh(data[i] * 1.15) * masterGain;
    if (i >= data.length - fadeOutSamples) {
      const remain = (data.length - 1 - i) / Math.max(1, fadeOutSamples);
      sample *= remain;
    }
    channel[i] = sample;
  }
  return buffer;
}

function synthesizeSound(ctx: AudioContext, kind: SoundKind): AudioBuffer {
  const sr = ctx.sampleRate;

  switch (kind) {
    case 'move': {
      // Warm wooden "tok": ~750Hz filtered noise impulse + 190->95Hz body thump over ~65ms
      const data = new Float32Array(Math.ceil(sr * 0.085));
      addWoodTok(data, sr, 0, {
        durationSec: 0.072,
        noiseFreqHz: 760,
        noiseQ: 2.1,
        noiseAmp: 0.58,
        bodyStartHz: 192,
        bodyEndHz: 94,
        bodyAmp: 0.48,
        bodyDecay: 52,
        overtoneHz: 430,
        overtoneAmp: 0.18,
        seed: 101,
      });
      return finalizeBuffer(ctx, data, 0.72);
    }

    case 'capture': {
      // Sharper double-layer wooden "clack-thud": ~1.4kHz snap + heavy 240->80Hz mahogany impact over ~95ms
      const data = new Float32Array(Math.ceil(sr * 0.12));
      // Layer 1: Crisp piece-against-piece wooden clack
      addWoodTok(data, sr, 0, {
        durationSec: 0.042,
        noiseFreqHz: 1420,
        noiseQ: 2.4,
        noiseAmp: 0.72,
        bodyStartHz: 520,
        bodyEndHz: 260,
        bodyAmp: 0.24,
        bodyDecay: 92,
        overtoneHz: 1020,
        overtoneAmp: 0.2,
        seed: 202,
      });
      // Layer 2: Heavier mahogany board impact 10ms later
      addWoodTok(data, sr, 0.01, {
        durationSec: 0.095,
        noiseFreqHz: 940,
        noiseQ: 1.7,
        noiseAmp: 0.52,
        bodyStartHz: 242,
        bodyEndHz: 78,
        bodyAmp: 0.62,
        bodyDecay: 36,
        overtoneHz: 390,
        overtoneAmp: 0.16,
        seed: 209,
      });
      return finalizeBuffer(ctx, data, 0.8);
    }

    case 'castle': {
      // Authentic double wooden tap: king at 0ms + slightly lighter rook at 115ms
      const data = new Float32Array(Math.ceil(sr * 0.22));
      addWoodTok(data, sr, 0, {
        durationSec: 0.072,
        noiseFreqHz: 740,
        noiseQ: 2.0,
        noiseAmp: 0.56,
        bodyStartHz: 185,
        bodyEndHz: 92,
        bodyAmp: 0.48,
        bodyDecay: 50,
        overtoneHz: 410,
        overtoneAmp: 0.17,
        seed: 301,
      });
      addWoodTok(data, sr, 0.115, {
        durationSec: 0.068,
        noiseFreqHz: 860,
        noiseQ: 2.2,
        noiseAmp: 0.46,
        bodyStartHz: 215,
        bodyEndHz: 108,
        bodyAmp: 0.39,
        bodyDecay: 56,
        overtoneHz: 480,
        overtoneAmp: 0.15,
        seed: 307,
      });
      return finalizeBuffer(ctx, data, 0.74);
    }

    case 'check': {
      // Crisp wood impact + subtle tense warm metallic bell chime (no sawtooth)
      const data = new Float32Array(Math.ceil(sr * 0.38));
      addWoodTok(data, sr, 0, {
        durationSec: 0.075,
        noiseFreqHz: 880,
        noiseQ: 2.1,
        noiseAmp: 0.52,
        bodyStartHz: 205,
        bodyEndHz: 95,
        bodyAmp: 0.44,
        bodyDecay: 50,
        overtoneHz: 450,
        overtoneAmp: 0.15,
        seed: 401,
      });
      const bellStart = Math.floor(sr * 0.016);
      const bellLen = data.length - bellStart;
      for (let i = 0; i < bellLen; i++) {
        const t = i / sr;
        const env = Math.min(1, t / 0.005) * Math.exp(-t * 8.2);
        const f1 = Math.sin(2 * Math.PI * 659.25 * t) * 0.24; // E5
        const f2 = Math.sin(2 * Math.PI * 987.77 * t) * 0.095 * Math.exp(-t * 3.5); // B5
        const f3 = Math.sin(2 * Math.PI * 1318.5 * t) * 0.045 * Math.exp(-t * 7.0); // E6
        data[bellStart + i] += (f1 + f2 + f3) * env;
      }
      return finalizeBuffer(ctx, data, 0.74);
    }

    case 'pawnHop': {
      // Playful wooden spring boing-tap + sparkle pop for Pawn jump landing
      const data = new Float32Array(Math.ceil(sr * 0.19));
      addWoodTok(data, sr, 0, {
        durationSec: 0.055,
        noiseFreqHz: 960,
        noiseQ: 2.5,
        noiseAmp: 0.42,
        bodyStartHz: 240,
        bodyEndHz: 145,
        bodyAmp: 0.34,
        bodyDecay: 64,
        overtoneHz: 560,
        overtoneAmp: 0.15,
        seed: 503,
      });
      // Upward wooden spring boing
      let boingPhase = 0;
      const boingLen = Math.floor(sr * 0.11);
      for (let i = 0; i < boingLen; i++) {
        const t = i / sr;
        const freq = 235 + 250 * (1 - Math.exp(-t * 28));
        boingPhase += (2 * Math.PI * freq) / sr;
        const env = Math.min(1, t / 0.004) * Math.exp(-t * 24);
        data[i] += Math.sin(boingPhase) * env * 0.25;
      }
      // Gentle sparkle pop at 42ms
      const popStart = Math.floor(sr * 0.042);
      const popLen = Math.min(data.length - popStart, Math.floor(sr * 0.12));
      for (let i = 0; i < popLen; i++) {
        const t = i / sr;
        const env = Math.min(1, t / 0.003) * Math.exp(-t * 26);
        const chime =
          Math.sin(2 * Math.PI * 880 * t) * 0.16 +
          Math.sin(2 * Math.PI * 1318.5 * t) * 0.09;
        data[popStart + i] += chime * env;
      }
      return finalizeBuffer(ctx, data, 0.72);
    }

    case 'success': {
      // Warm pleasant marimba/piano major triad arpeggio: C5 - E5 - G5 - C6
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const spacingSec = 0.072;
      const noteTailSec = 0.34;
      const totalSec = spacingSec * (notes.length - 1) + noteTailSec;
      const data = new Float32Array(Math.ceil(sr * totalSec));

      notes.forEach((freq, idx) => {
        const start = Math.floor(idx * spacingSec * sr);
        const len = Math.min(data.length - start, Math.floor(noteTailSec * sr));
        const gain = idx === notes.length - 1 ? 0.3 : 0.24;
        for (let i = 0; i < len; i++) {
          const t = i / sr;
          const attack = Math.min(1, t / 0.0035);
          const decay = Math.exp(-t * (idx === notes.length - 1 ? 6.5 : 9.2));
          const mallet = Math.sin(2 * Math.PI * freq * 3.98 * t) * Math.exp(-t * 110) * 0.14;
          const body =
            Math.sin(2 * Math.PI * freq * t) +
            Math.sin(2 * Math.PI * freq * 2 * t) * 0.18 * Math.exp(-t * 14);
          data[start + i] += (body + mallet) * attack * decay * gain;
        }
      });
      return finalizeBuffer(ctx, data, 0.72);
    }

    case 'wrong': {
      // Gentle muted low wooden double-thud (warm, non-annoying)
      const data = new Float32Array(Math.ceil(sr * 0.23));
      addWoodTok(data, sr, 0, {
        durationSec: 0.085,
        noiseFreqHz: 420,
        noiseQ: 1.5,
        noiseAmp: 0.24,
        bodyStartHz: 162,
        bodyEndHz: 112,
        bodyAmp: 0.42,
        bodyDecay: 34,
        overtoneHz: 270,
        overtoneAmp: 0.08,
        seed: 601,
      });
      addWoodTok(data, sr, 0.092, {
        durationSec: 0.11,
        noiseFreqHz: 360,
        noiseQ: 1.4,
        noiseAmp: 0.2,
        bodyStartHz: 128,
        bodyEndHz: 84,
        bodyAmp: 0.44,
        bodyDecay: 28,
        overtoneHz: 215,
        overtoneAmp: 0.07,
        seed: 607,
      });
      return finalizeBuffer(ctx, data, 0.68);
    }

    case 'promote': {
      // Royal wood placement + ascending golden fifth & octave shimmer (C5 -> G5 -> C6)
      const data = new Float32Array(Math.ceil(sr * 0.46));
      addWoodTok(data, sr, 0, {
        durationSec: 0.078,
        noiseFreqHz: 980,
        noiseQ: 2.2,
        noiseAmp: 0.56,
        bodyStartHz: 225,
        bodyEndHz: 105,
        bodyAmp: 0.5,
        bodyDecay: 46,
        overtoneHz: 510,
        overtoneAmp: 0.18,
        seed: 701,
      });
      const notes = [523.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const start = Math.floor((0.025 + idx * 0.065) * sr);
        const len = Math.min(data.length - start, Math.floor(0.28 * sr));
        for (let i = 0; i < len; i++) {
          const t = i / sr;
          const env = Math.min(1, t / 0.004) * Math.exp(-t * 7.5);
          data[start + i] +=
            (Math.sin(2 * Math.PI * freq * t) * 0.24 +
              Math.sin(2 * Math.PI * freq * 2 * t) * 0.08) *
            env;
        }
      });
      return finalizeBuffer(ctx, data, 0.75);
    }

    case 'gameStart': {
      // Crisp wooden board ready double-tap + warm fifth interval
      const data = new Float32Array(Math.ceil(sr * 0.3));
      addWoodTok(data, sr, 0, {
        durationSec: 0.065,
        noiseFreqHz: 820,
        noiseQ: 2.1,
        noiseAmp: 0.48,
        bodyStartHz: 195,
        bodyEndHz: 100,
        bodyAmp: 0.42,
        bodyDecay: 52,
        overtoneHz: 440,
        overtoneAmp: 0.15,
        seed: 733,
      });
      const chimeStart = Math.floor(sr * 0.045);
      const chimeLen = data.length - chimeStart;
      for (let i = 0; i < chimeLen; i++) {
        const t = i / sr;
        const env = Math.min(1, t / 0.004) * Math.exp(-t * 10.5);
        data[chimeStart + i] +=
          (Math.sin(2 * Math.PI * 440 * t) * 0.18 +
            Math.sin(2 * Math.PI * 659.25 * t) * 0.16) *
          env;
      }
      return finalizeBuffer(ctx, data, 0.72);
    }

    case 'victory': {
      // Triumphant major fanfare: C5 - E5 - G5 - B5 - C6
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
      const spacingSec = 0.075;
      const tailSec = 0.48;
      const data = new Float32Array(Math.ceil(sr * (spacingSec * 4 + tailSec)));
      notes.forEach((freq, idx) => {
        const start = Math.floor(idx * spacingSec * sr);
        const len = Math.min(data.length - start, Math.floor(tailSec * sr));
        const gain = idx === notes.length - 1 ? 0.32 : 0.22;
        for (let i = 0; i < len; i++) {
          const t = i / sr;
          const env = Math.min(1, t / 0.004) * Math.exp(-t * (idx === 4 ? 4.8 : 8.5));
          data[start + i] +=
            (Math.sin(2 * Math.PI * freq * t) +
              Math.sin(2 * Math.PI * freq * 2 * t) * 0.2 * Math.exp(-t * 10)) *
            env *
            gain;
        }
      });
      return finalizeBuffer(ctx, data, 0.76);
    }

    case 'defeat': {
      // Soft descending minor cadence: E4 -> C4 -> A3
      const notes = [329.63, 261.63, 220.0];
      const spacingSec = 0.11;
      const tailSec = 0.38;
      const data = new Float32Array(Math.ceil(sr * (spacingSec * 2 + tailSec)));
      notes.forEach((freq, idx) => {
        const start = Math.floor(idx * spacingSec * sr);
        const len = Math.min(data.length - start, Math.floor(tailSec * sr));
        for (let i = 0; i < len; i++) {
          const t = i / sr;
          const env = Math.min(1, t / 0.006) * Math.exp(-t * 6.5);
          data[start + i] += Math.sin(2 * Math.PI * freq * t) * env * 0.24;
        }
      });
      return finalizeBuffer(ctx, data, 0.68);
    }

    case 'lowTime': {
      // Subtle crisp clock tick (1.15kHz wood-rim click)
      const data = new Float32Array(Math.ceil(sr * 0.06));
      for (let i = 0; i < data.length; i++) {
        const t = i / sr;
        const env = Math.min(1, t / 0.001) * Math.exp(-t * 85);
        data[i] =
          (Math.sin(2 * Math.PI * 1150 * t) * 0.28 +
            Math.sin(2 * Math.PI * 1720 * t) * 0.12) *
          env;
      }
      return finalizeBuffer(ctx, data, 0.62);
    }
  }
}

function getSoundBuffer(ctx: AudioContext, kind: SoundKind): AudioBuffer {
  if (cachedCtx !== ctx) {
    bufferCache.clear();
    cachedCtx = ctx;
  }
  const existing = bufferCache.get(kind);
  if (existing) return existing;
  const synthesized = synthesizeSound(ctx, kind);
  bufferCache.set(kind, synthesized);
  return synthesized;
}

export function playMoveSound(kind: SoundKind): void {
  if (isBoardSfxMuted()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const buffer = getSoundBuffer(ctx, kind);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start(ctx.currentTime);
  } catch {
    // Safe no-op in headless/test environments without AudioContext
  }
}

/**
 * Coalesces dense piece landing timestamps into crisp, distinct tactile clicks
 * (~36ms minimum spacing, matching Chess in the Park's ~15-16 rapid pop-toks across ~0.7s).
 */
export function coalesceSpawnImpactOffsets(
  rawOffsetsSec: readonly number[],
  minGapSec = 0.036,
): number[] {
  if (!rawOffsetsSec || rawOffsetsSec.length === 0) return [];
  const sorted = [...rawOffsetsSec]
    .filter((t) => Number.isFinite(t) && t >= 0)
    .sort((a, b) => a - b);
  if (sorted.length === 0) return [];
  const out: number[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] - out[out.length - 1] >= minGapSec) {
      out.push(sorted[i]);
    }
  }
  return out;
}

export function stopPieceSpawnCascadeSound(): void {
  if (activeSpawnCascadeSource) {
    try {
      activeSpawnCascadeSource.stop();
      activeSpawnCascadeSource.disconnect();
    } catch {
      // Ignore already-stopped source errors
    }
    activeSpawnCascadeSource = null;
  }
}

/**
 * Plays a sample-accurate rapid hollow-wood / tactile pop-tok cascade synchronized with
 * the diagonal piece spawn wave for the purchased 'sweet' (Bánh Ngọt) & 'wizard' (Phù Thuỷ) sets.
 */
export function playPieceSpawnCascadeSound(
  rawImpactOffsetsSec: readonly number[],
  themeVariant: 'sweet' | 'wizard' = 'sweet',
): void {
  if (isBoardSfxMuted()) return;
  const taps = coalesceSpawnImpactOffsets(rawImpactOffsetsSec, 0.036);
  if (taps.length === 0) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    stopPieceSpawnCascadeSound();

    const sr = ctx.sampleRate;
    const lastTapSec = taps[taps.length - 1];
    const totalSec = Math.min(2.2, lastTapSec + 0.14);
    const data = new Float32Array(Math.ceil(sr * totalSec));
    const basePitch = themeVariant === 'wizard' ? 1.06 : 0.99;

    taps.forEach((offsetSec, idx) => {
      const progress = taps.length > 1 ? idx / (taps.length - 1) : 0;
      // Deterministic micro-humanization + gentle upward contour like Chess in the Park
      const jitter = (((idx * 7 + 3) % 11) - 5) * 0.011;
      const pitch = basePitch * (0.94 + 0.13 * progress + jitter);
      const isFinalAccent = idx === taps.length - 1;
      const vel = isFinalAccent ? 1.08 : 0.86 + ((idx * 5) % 4) * 0.04;

      // Tight, dry hollow-wood/resin piece pop-tok (~52ms, zero muddy tail)
      addWoodTok(data, sr, offsetSec, {
        durationSec: 0.054,
        noiseFreqHz: 1120 * pitch,
        noiseQ: 2.35,
        noiseAmp: 0.54 * vel,
        bodyStartHz: 332 * pitch,
        bodyEndHz: 152 * pitch,
        bodyAmp: 0.46 * vel,
        bodyDecay: 74,
        overtoneHz: 685 * pitch,
        overtoneAmp: 0.19 * vel,
        seed: 901 + idx * 37,
      });

      // Crisp short air-pop transient ("pop-tok" snap on board contact)
      const popStart = Math.max(0, Math.floor(offsetSec * sr));
      const popLen = Math.min(data.length - popStart, Math.floor(sr * 0.024));
      let popPhase = 0;
      for (let i = 0; i < popLen; i++) {
        const t = i / sr;
        const freq = (540 - 210 * (t / 0.024)) * pitch;
        popPhase += (2 * Math.PI * freq) / sr;
        const env = Math.min(1, t / 0.0007) * Math.exp(-t * 145);
        data[popStart + i] += Math.sin(popPhase) * env * (0.22 * vel);
      }
    });

    const buffer = finalizeBuffer(ctx, data, 0.76);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.onended = () => {
      if (activeSpawnCascadeSource === src) {
        activeSpawnCascadeSource = null;
      }
    };
    activeSpawnCascadeSource = src;
    src.start(ctx.currentTime);
  } catch {
    // Safe no-op in headless/test environments
  }
}

/**
 * Plays a pitch-ascending crystal combo chime for Puzzle Rush & Coordinate streaks.
 */
export function playStreakChime(streak: number): void {
  if (isBoardSfxMuted()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const buffer = getSoundBuffer(ctx, 'success');
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const clampedSteps = Math.max(0, Math.min(12, streak - 1));
    src.playbackRate.value = Math.pow(2, clampedSteps / 18);
    src.connect(ctx.destination);
    src.start(ctx.currentTime);
  } catch {
    // Safe no-op in headless/test environments
  }
}
