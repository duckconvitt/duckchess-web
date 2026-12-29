import { isBoardSfxMuted } from '@/utils/chessSounds';

export type ChestSfxKind = 'unlock' | 'tick' | 'land' | 'reveal';

const CHEST_SFX_URLS: Record<ChestSfxKind, string> = {
  unlock: '/assets/sfx/chest/chest_unlock.mp3',
  tick: '/assets/sfx/chest/roulette_tick.mp3',
  land: '/assets/sfx/chest/chest_land.mp3',
  reveal: '/assets/sfx/chest/chest_reveal.mp3',
};

let chestAudioCtx: AudioContext | null = null;
const decodedBuffers = new Map<ChestSfxKind, AudioBuffer>();
const inFlightLoads = new Map<ChestSfxKind, Promise<AudioBuffer | null>>();

function getChestAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!chestAudioCtx) {
    chestAudioCtx = new Ctx();
  }
  if (chestAudioCtx.state === 'suspended') {
    chestAudioCtx.resume().catch(() => {});
  }
  return chestAudioCtx;
}

async function loadChestBuffer(kind: ChestSfxKind): Promise<AudioBuffer | null> {
  const existing = decodedBuffers.get(kind);
  if (existing) return existing;
  const pending = inFlightLoads.get(kind);
  if (pending) return pending;

  const task = (async () => {
    try {
      const ctx = getChestAudioContext();
      if (!ctx) return null;
      const res = await fetch(CHEST_SFX_URLS[kind], { cache: 'force-cache' });
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      if (arr.byteLength < 128) return null;
      const decoded = await ctx.decodeAudioData(arr.slice(0));
      decodedBuffers.set(kind, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      inFlightLoads.delete(kind);
    }
  })();

  inFlightLoads.set(kind, task);
  return task;
}

/**
 * Preloads all 4 CC0 Treasure Chest & CS2 Roulette audio files into Web Audio RAM
 * so high-speed roulette card ticks fire with < 1ms jitter.
 */
export function preloadChestSfx(): void {
  if (typeof window === 'undefined') return;
  for (const kind of ['unlock', 'tick', 'land', 'reveal'] as const) {
    void loadChestBuffer(kind);
  }
}

/**
 * Instant WebAudio physical fallback if an MP3 is still streaming over slow mobile network.
 */
function playFallbackSynth(ctx: AudioContext, kind: ChestSfxKind, rate = 1): void {
  const now = ctx.currentTime;
  if (kind === 'tick') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180 * rate, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.032);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.038);
    return;
  }

  if (kind === 'unlock') {
    const freqs = [196, 261.63, 392];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.09;
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.18, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
    return;
  }

  if (kind === 'land') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.25);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
    return;
  }

  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  notes.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const t0 = now + idx * 0.075;
    osc.frequency.setValueAtTime(f, t0);
    gain.gain.setValueAtTime(0.2, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.56);
  });
}

export function playChestSfx(
  kind: ChestSfxKind,
  options?: { playbackRate?: number; volume?: number; force?: boolean },
): void {
  if (!options?.force && isBoardSfxMuted()) return;
  try {
    const ctx = getChestAudioContext();
    if (!ctx) return;
    const rate = options?.playbackRate ?? 1;
    const vol = Math.max(0.05, Math.min(1, options?.volume ?? 0.85));
    const buf = decodedBuffers.get(kind);
    if (buf) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buf;
      src.playbackRate.value = rate;
      gain.gain.value = vol;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(ctx.currentTime);
      return;
    }
    void loadChestBuffer(kind);
    playFallbackSynth(ctx, kind, rate);
  } catch {
    // Safe no-op in headless test environments
  }
}
