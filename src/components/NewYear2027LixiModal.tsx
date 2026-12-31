import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Loader2, ShieldCheck, Volume2, VolumeX, X } from 'lucide-react';
import { GemCrystalIcon } from '@/components/GemHubModal';
import type { GemMilestoneKey, GemWalletStatus, UserProfile } from '@/shared/types';

const BGM_SRC = '/assets/sfx/newyear/tet_bgm.mp3';
const FIREWORK_EXPLOSION_SRCS = [
  '/assets/sfx/newyear/explosion0.mp3',
  '/assets/sfx/newyear/explosion1.mp3',
  '/assets/sfx/newyear/explosion2.mp3',
] as const;

const FIREWORK_PALETTES: ReadonlyArray<readonly [string, string, string]> = [
  ['#FFD166', '#FFF3B0', '#FF9F1C'], // Golden Willow
  ['#FF4D6D', '#FFB3C1', '#FFD166'], // Crimson Sakura Chrysanthemum
  ['#4CC9F0', '#B8F2E6', '#FFD166'], // Celestial Cyan & Gold
  ['#F72585', '#FF9E00', '#FFF3B0'], // Royal Festival Peony
  ['#06D6A0', '#A8F9DF', '#FFD166'], // Emerald Jade
];

interface CoupletScrollSpec {
  id: string;
  words: readonly [string, string, string, string];
  seal: string;
  delayMs: number;
  offsetYClass: string;
}

const LEFT_COUPLET_SCROLLS: readonly CoupletScrollSpec[] = [
  {
    id: 'scroll-left-outer',
    words: ['KHAI', 'XUÂN', 'ĐẠI', 'THẮNG'],
    seal: 'LỘC',
    delayMs: 40,
    offsetYClass: 'md:-translate-y-4',
  },
  {
    id: 'scroll-left-inner',
    words: ['VẠN', 'SỰ', 'NHƯ', 'Ý'],
    seal: 'PHÚC',
    delayMs: 170,
    offsetYClass: 'md:translate-y-3',
  },
];

const RIGHT_COUPLET_SCROLLS: readonly CoupletScrollSpec[] = [
  {
    id: 'scroll-right-inner',
    words: ['TẤN', 'TÀI', 'TẤN', 'LỘC'],
    seal: 'TÀI',
    delayMs: 170,
    offsetYClass: 'md:translate-y-3',
  },
  {
    id: 'scroll-right-outer',
    words: ['KỲ', 'ĐẠO', 'THĂNG', 'HOA'],
    seal: '2027',
    delayMs: 40,
    offsetYClass: 'md:-translate-y-4',
  },
];

type PetalKind = 'sakura' | 'mai';
type FireworkStyle = 'chrysanthemum' | 'willow' | 'doubleRing';

interface RocketParticle {
  x: number;
  y: number;
  trail: Array<{ x: number; y: number }>;
  vx: number;
  vy: number;
  frames: number;
  palette: readonly [string, string, string];
  style: FireworkStyle;
  withSound: boolean;
}

interface SparkParticle {
  x: number;
  y: number;
  trail: Array<{ x: number; y: number }>;
  maxTrail: number;
  vx: number;
  vy: number;
  drag: number;
  gravity: number;
  color: string;
  alpha: number;
  decay: number;
  glitter: boolean;
}

interface SkyFlash {
  x: number;
  y: number;
  r: number;
  color: string;
  alpha: number;
}

interface BlossomPetal {
  x: number;
  y: number;
  size: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  spin3D: number;
  vspin3D: number;
  swayPhase: number;
  kind: PetalKind;
}

interface BurstRibbon {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  isPetal: boolean;
  kind: PetalKind;
  color: string;
  life: number;
}

function drawHeartNotchedPetal(
  ctx: CanvasRenderingContext2D,
  size: number,
  kind: PetalKind,
): void {
  ctx.beginPath();
  ctx.moveTo(0, size * 0.85);
  ctx.bezierCurveTo(
    -size * 0.9,
    size * 0.35,
    -size * 0.85,
    -size * 0.65,
    -size * 0.22,
    -size * 0.92,
  );
  ctx.lineTo(0, -size * 0.64);
  ctx.lineTo(size * 0.22, -size * 0.92);
  ctx.bezierCurveTo(
    size * 0.85,
    -size * 0.65,
    size * 0.9,
    size * 0.35,
    0,
    size * 0.85,
  );
  ctx.closePath();

  const grad = ctx.createLinearGradient(0, -size, 0, size);
  if (kind === 'sakura') {
    grad.addColorStop(0, 'rgba(255, 226, 235, 0.96)');
    grad.addColorStop(0.55, 'rgba(255, 166, 193, 0.91)');
    grad.addColorStop(1, 'rgba(244, 114, 160, 0.86)');
  } else {
    grad.addColorStop(0, 'rgba(255, 249, 196, 0.96)');
    grad.addColorStop(0.55, 'rgba(255, 213, 79, 0.93)');
    grad.addColorStop(1, 'rgba(245, 158, 11, 0.89)');
  }
  ctx.fillStyle = grad;
  ctx.fill();
}

/**
 * Imperial Red-and-Gold Hanging Scroll (`Câu Đối Cuộn Đỏ Vàng` inspired by traditional East Asian / Vietnamese Tết scrolls):
 * - Top & bottom 3D red lacquer cylindrical rollers with carved metallic gold filigree end-caps
 * - Two miniature red lanterns with silk tassels hanging from the top roller's golden end-caps
 * - Cream xuan-paper decorated with vermilion plum/peach blossom branches at top & bottom
 * - Physically unrolls downward from 0px height to full height when `unrolled` becomes true
 */
const ImperialTetScroll: React.FC<{
  spec: CoupletScrollSpec;
  unrolled: boolean;
  compact?: boolean;
}> = ({ spec, unrolled, compact = false }) => {
  const targetBodyHeight = compact ? 156 : 272;
  const scrollWidthClass = compact ? 'w-[70px]' : 'w-[92px] lg:w-[104px]';
  const rollerWidthClass = compact ? 'w-[86px]' : 'w-[114px] lg:w-[128px]';

  return (
    <div
      data-testid={`newyear-couplet-${spec.id}`}
      className={`pointer-events-none flex flex-col items-center transition-all duration-500 ${spec.offsetYClass} ${
        unrolled ? 'opacity-100 scale-100' : 'opacity-0 scale-90'
      }`}
      style={{
        transitionDelay: unrolled ? `${spec.delayMs}ms` : '0ms',
      }}
    >
      {/* Top Cylindrical Red Lacquer Roller + Carved Gold End-Caps + 2 Hanging Mini Red Lanterns */}
      <div className={`relative z-20 flex h-[18px] items-center justify-between ${rollerWidthClass}`}>
        {/* Left Carved Gold End-Cap */}
        <div
          className="relative h-[20px] w-[13px] shrink-0 rounded-l-[4px] border border-[#FFF1A8]/55 shadow-md"
          style={{
            background:
              'linear-gradient(180deg, #5A3A08 0%, #F7D056 32%, #FFF3B0 50%, #C78B16 76%, #4B2E05 100%)',
          }}
        >
          {/* Mini Hanging Red Lantern (Left) */}
          <div
            className="absolute left-1/2 top-[19px] flex -translate-x-1/2 flex-col items-center"
            style={{
              transformOrigin: 'top center',
              animation: unrolled ? 'ctTetLanternSway 3.1s ease-in-out infinite' : 'none',
            }}
          >
            <div className="h-2 w-[1.5px] bg-[#F5C542]" />
            <div className="h-[3px] w-[8px] rounded-full bg-[#F5C542]" />
            <div
              className="h-[11px] w-[13px] rounded-full border border-[#FDE68A]/65 shadow-[0_0_8px_rgba(239,68,68,0.65)]"
              style={{
                background:
                  'radial-gradient(circle at 38% 35%, #FF7875 0%, #E11D2A 58%, #880912 100%)',
              }}
            />
            <div className="h-[3px] w-[7px] rounded-full bg-[#F5C542]" />
            <div className="h-3.5 w-[2px] rounded-b bg-gradient-to-b from-[#EF4444] to-[#B91C1C]" />
          </div>
        </div>

        {/* Center Glossy Red Cylindrical Roller Bar */}
        <div
          className="h-[16px] flex-1 border-y border-[#F6C453]/65 shadow-[0_4px_10px_rgba(0,0,0,0.6)]"
          style={{
            background:
              'linear-gradient(180deg, #7C080F 0%, #DC1E28 28%, #FF6B72 46%, #B8111A 74%, #5E050A 100%)',
          }}
        />

        {/* Right Carved Gold End-Cap */}
        <div
          className="relative h-[20px] w-[13px] shrink-0 rounded-r-[4px] border border-[#FFF1A8]/55 shadow-md"
          style={{
            background:
              'linear-gradient(180deg, #5A3A08 0%, #F7D056 32%, #FFF3B0 50%, #C78B16 76%, #4B2E05 100%)',
          }}
        >
          {/* Mini Hanging Red Lantern (Right) */}
          <div
            className="absolute left-1/2 top-[19px] flex -translate-x-1/2 flex-col items-center"
            style={{
              transformOrigin: 'top center',
              animation: unrolled ? 'ctTetLanternSway 3.1s ease-in-out 0.6s infinite' : 'none',
            }}
          >
            <div className="h-2 w-[1.5px] bg-[#F5C542]" />
            <div className="h-[3px] w-[8px] rounded-full bg-[#F5C542]" />
            <div
              className="h-[11px] w-[13px] rounded-full border border-[#FDE68A]/65 shadow-[0_0_8px_rgba(239,68,68,0.65)]"
              style={{
                background:
                  'radial-gradient(circle at 38% 35%, #FF7875 0%, #E11D2A 58%, #880912 100%)',
              }}
            />
            <div className="h-[3px] w-[7px] rounded-full bg-[#F5C542]" />
            <div className="h-3.5 w-[2px] rounded-b bg-gradient-to-b from-[#EF4444] to-[#B91C1C]" />
          </div>
        </div>
      </div>

      {/* Unrolling Silk & Cream Xuan-Paper Body */}
      <div
        className={`relative z-10 overflow-hidden shadow-[0_14px_32px_rgba(0,0,0,0.68)] ${scrollWidthClass}`}
        style={{
          height: unrolled ? `${targetBodyHeight}px` : '0px',
          transition: `height 820ms cubic-bezier(0.22, 1, 0.36, 1) ${spec.delayMs + 70}ms`,
          background: 'linear-gradient(90deg, #B8111A 0%, #DF1F29 50%, #B8111A 100%)',
          padding: compact ? '4px' : '6px',
          borderLeft: '1px solid rgba(246,196,83,0.5)',
          borderRight: '1px solid rgba(246,196,83,0.5)',
        }}
      >
        {/* Inner Gold Frame + Cream Parchment */}
        <div
          className="relative flex h-full w-full flex-col items-center justify-between overflow-hidden rounded-[2px] py-2.5"
          style={{
            height: `${targetBodyHeight - (compact ? 8 : 12)}px`,
            border: '1.5px solid #E5A92E',
            background:
              'linear-gradient(180deg, #FFFDF5 0%, #FBF0D4 50%, #FFF9E6 100%)',
          }}
        >
          {/* Top Vermilion Plum Blossom Branch SVG */}
          <svg
            viewBox="0 0 100 36"
            className="pointer-events-none absolute inset-x-0 top-0 w-full opacity-85"
            aria-hidden="true"
          >
            <path
              d="M0,4 Q32,12 58,24 M28,10 Q42,22 38,31 M45,17 Q68,14 84,22"
              stroke="#C81E28"
              strokeWidth="1.7"
              fill="none"
              strokeLinecap="round"
            />
            <circle cx="58" cy="24" r="4.2" fill="#E11D2A" />
            <circle cx="58" cy="24" r="1.4" fill="#FDE68A" />
            <circle cx="38" cy="30" r="3.4" fill="#EF4444" />
            <circle cx="72" cy="17" r="3.6" fill="#DC2626" />
            <circle cx="85" cy="22" r="2.8" fill="#F43F5E" />
            <circle cx="18" cy="14" r="3.2" fill="#E11D2A" />
          </svg>

          {/* Vertical Festive Tết Calligraphy Words */}
          <div
            className={`relative z-10 my-auto flex flex-col items-center justify-center ${
              compact ? 'gap-1 pt-1' : 'gap-2.5 pt-2'
            }`}
          >
            {spec.words.map((word, idx) => (
              <span
                key={`${spec.id}-${idx}`}
                style={{ fontFamily: "'Noto Serif', 'Times New Roman', serif" }}
                className={`font-extrabold tracking-normal text-[#9E0E17] drop-shadow-[0_1px_0_rgba(245,184,46,0.45)] ${
                  compact ? 'text-[11px]' : 'text-[14px] lg:text-[15px]'
                }`}
              >
                {word}
              </span>
            ))}

            {/* Traditional Vermilion Square Seal Stamp at Bottom of Calligraphy */}
            <span
              className={`mt-0.5 inline-flex items-center justify-center rounded-[2px] border border-[#991B1B] bg-[#C81E28] font-mono font-black text-[#FFF7D6] shadow-sm ${
                compact ? 'px-1 py-0.5 text-[7.5px]' : 'px-1.5 py-0.5 text-[9px]'
              }`}
            >
              {spec.seal}
            </span>
          </div>

          {/* Bottom Vermilion Plum Blossom Branch SVG */}
          <svg
            viewBox="0 0 100 34"
            className="pointer-events-none absolute inset-x-0 bottom-0 w-full opacity-85"
            aria-hidden="true"
          >
            <path
              d="M100,31 Q65,24 36,12 M68,25 Q54,14 58,6 M48,18 Q26,22 14,15"
              stroke="#C81E28"
              strokeWidth="1.6"
              fill="none"
              strokeLinecap="round"
            />
            <circle cx="36" cy="12" r="4" fill="#E11D2A" />
            <circle cx="36" cy="12" r="1.3" fill="#FDE68A" />
            <circle cx="58" cy="7" r="3.1" fill="#EF4444" />
            <circle cx="22" cy="18" r="3.4" fill="#DC2626" />
            <circle cx="80" cy="22" r="3" fill="#E11D2A" />
          </svg>
        </div>
      </div>

      {/* Bottom Cylindrical Red Lacquer Roller + Carved Gold End-Caps (Travels downward as scroll unrolls!) */}
      <div className={`relative z-20 flex h-[17px] items-center justify-between ${rollerWidthClass}`}>
        <div
          className="h-[19px] w-[13px] shrink-0 rounded-l-[4px] border border-[#FFF1A8]/55 shadow-md"
          style={{
            background:
              'linear-gradient(180deg, #5A3A08 0%, #F7D056 32%, #FFF3B0 50%, #C78B16 76%, #4B2E05 100%)',
          }}
        />
        <div
          className="h-[15px] flex-1 border-y border-[#F6C453]/65 shadow-[0_6px_14px_rgba(0,0,0,0.75)]"
          style={{
            background:
              'linear-gradient(180deg, #7C080F 0%, #DC1E28 28%, #FF6B72 46%, #B8111A 74%, #5E050A 100%)',
          }}
        />
        <div
          className="h-[19px] w-[13px] shrink-0 rounded-r-[4px] border border-[#FFF1A8]/55 shadow-md"
          style={{
            background:
              'linear-gradient(180deg, #5A3A08 0%, #F7D056 32%, #FFF3B0 50%, #C78B16 76%, #4B2E05 100%)',
          }}
        />
      </div>
    </div>
  );
};

export const NewYear2027LixiModal: React.FC<{
  open: boolean;
  user: UserProfile;
  status: GemWalletStatus | null;
  onClaimMilestone: (milestone: GemMilestoneKey) => Promise<{
    newlyClaimed: boolean;
    addedGems: number;
    messageVi: string;
  }>;
  onUpgradeGuestAccount: (params: {
    username: string;
    newPassword: string;
    displayName?: string;
  }) => Promise<string>;
  onClose: () => void;
}> = ({
  open,
  user,
  status,
  onClaimMilestone,
  onUpgradeGuestAccount,
  onClose,
}) => {
  const lixiMeta = status?.milestones?.newYear2027Lixi;

  const [envelopeOpened, setEnvelopeOpened] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [awardedGems, setAwardedGems] = useState<number | null>(
    lixiMeta?.claimedGems ?? null,
  );
  const [errorVi, setErrorVi] = useState<string | null>(null);
  const [showSecurityStep, setShowSecurityStep] = useState(false);
  const [guestUsername, setGuestUsername] = useState<string>(user.username ?? '');
  const [guestPassword, setGuestPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const activeExplosionElsRef = useRef<Set<HTMLAudioElement>>(new Set());
  const webAudioCtxRef = useRef<AudioContext | null>(null);
  const audioMutedRef = useRef<boolean>(false);
  audioMutedRef.current = audioMuted;
  const userInteractedRef = useRef<boolean>(false);
  const grandSalvoFnRef = useRef<(() => void) | null>(null);
  const envelopeBurstFnRef = useRef<(() => void) | null>(null);
  const salvoTimersRef = useRef<number[]>([]);

  const isAccountSecured = Boolean(
    status?.accountSecured ||
      user.hasPassword ||
      user.provider === 'password' ||
      user.provider === 'google',
  );
  const alreadyClaimed = Boolean(lixiMeta?.claimed);
  const displayAwardedGems = awardedGems ?? lixiMeta?.claimedGems ?? null;

  const getWebAudio = useCallback((): AudioContext | null => {
    if (audioMutedRef.current) return null;
    try {
      if (!webAudioCtxRef.current) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AC) {
          webAudioCtxRef.current = new AC();
        }
      }
      if (webAudioCtxRef.current && webAudioCtxRef.current.state === 'suspended') {
        void webAudioCtxRef.current.resume().catch(() => {});
      }
      return webAudioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const stopAllModalAudio = useCallback(() => {
    for (const tid of salvoTimersRef.current) {
      window.clearTimeout(tid);
    }
    salvoTimersRef.current = [];

    if (bgmRef.current) {
      try {
        bgmRef.current.pause();
        bgmRef.current.currentTime = 0;
      } catch {
        // Ignore media cleanup errors
      }
      bgmRef.current = null;
    }

    for (const el of activeExplosionElsRef.current) {
      try {
        el.pause();
        el.currentTime = 0;
      } catch {
        // Ignore
      }
    }
    activeExplosionElsRef.current.clear();

    if (webAudioCtxRef.current) {
      const ctx = webAudioCtxRef.current;
      webAudioCtxRef.current = null;
      void ctx.close().catch(() => {});
    }
  }, []);

  const playRealFireworkMp3 = useCallback((volumeScale = 0.34) => {
    if (audioMutedRef.current) return;
    try {
      const src =
        FIREWORK_EXPLOSION_SRCS[Math.floor(Math.random() * FIREWORK_EXPLOSION_SRCS.length)];
      const el = new Audio(src);
      el.volume = Math.max(0.05, Math.min(0.65, volumeScale));
      activeExplosionElsRef.current.add(el);
      const cleanup = () => {
        activeExplosionElsRef.current.delete(el);
      };
      el.addEventListener('ended', cleanup, { once: true });
      el.addEventListener('error', cleanup, { once: true });
      void el.play().catch(cleanup);
    } catch {
      // Safe no-op in headless environments
    }
  }, []);

  const playRocketWhistleSfx = useCallback(() => {
    const ctx = getWebAudio();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, t0);
      osc.frequency.exponentialRampToValueAtTime(1880, t0 + 0.32);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.05, t0 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.33);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.34);
    } catch {
      // Ignore WebAudio errors
    }
  }, [getWebAudio]);

  const playSpringWindChimeSfx = useCallback(() => {
    const ctx = getWebAudio();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime;
      const bells = [1567.98, 1760.0, 2093.0, 2637.02];
      bells.forEach((freq, idx) => {
        const st = t0 + 0.04 + idx * 0.085;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.001, st);
        g.gain.linearRampToValueAtTime(0.075, st + 0.006);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.52);
        osc.connect(g).connect(ctx.destination);
        osc.start(st);
        osc.stop(st + 0.55);
      });
    } catch {
      // Ignore
    }
  }, [getWebAudio]);

  const playEnvelopeAndScrollUnfurlSfx = useCallback(() => {
    const ctx = getWebAudio();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime;
      const len = Math.floor(ctx.sampleRate * 0.55);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }

      // 1. Crisp red-envelope paper slide + 4 silk scrolls unfurling whoosh
      const paper = ctx.createBufferSource();
      paper.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1350, t0);
      bp.frequency.linearRampToValueAtTime(2400, t0 + 0.18);
      bp.frequency.exponentialRampToValueAtTime(680, t0 + 0.52);
      bp.Q.value = 1.65;
      const pg = ctx.createGain();
      pg.gain.setValueAtTime(0.01, t0);
      pg.gain.linearRampToValueAtTime(0.18, t0 + 0.06);
      pg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.54);
      paper.connect(bp).connect(pg).connect(ctx.destination);
      paper.start(t0);

      // 2. Party popper snap
      const pop = ctx.createOscillator();
      const popG = ctx.createGain();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(395, t0 + 0.07);
      pop.frequency.exponentialRampToValueAtTime(95, t0 + 0.14);
      popG.gain.setValueAtTime(0.32, t0 + 0.07);
      popG.gain.exponentialRampToValueAtTime(0.001, t0 + 0.145);
      pop.connect(popG).connect(ctx.destination);
      pop.start(t0 + 0.07);
      pop.stop(t0 + 0.15);

      // 3. Oriental Pentatonic Guzheng Glissando (C5 - D5 - E5 - G5 - A5 - C6)
      const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
      notes.forEach((freq, idx) => {
        const st = t0 + 0.1 + idx * 0.056;
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        const g = ctx.createGain();
        o1.type = 'triangle';
        o2.type = 'sine';
        o1.frequency.value = freq;
        o2.frequency.value = freq * 2;
        g.gain.setValueAtTime(0.001, st);
        g.gain.linearRampToValueAtTime(idx === 5 ? 0.22 : 0.14, st + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, st + (idx === 5 ? 0.9 : 0.45));
        o1.connect(g);
        const og = ctx.createGain();
        og.gain.value = 0.28;
        o2.connect(og).connect(g);
        g.connect(ctx.destination);
        o1.start(st);
        o2.start(st);
        o1.stop(st + 0.95);
        o2.stop(st + 0.95);
      });
    } catch {
      // Ignore
    }
  }, [getWebAudio]);

  // Reset modal UI & start continuous Tết BGM immediately upon opening; stop 100% upon closing!
  useEffect(() => {
    if (!open) {
      stopAllModalAudio();
      return;
    }

    setEnvelopeOpened(alreadyClaimed);
    setClaiming(false);
    setErrorVi(null);
    setShowSecurityStep(false);
    setGuestUsername(user.username ?? '');
    setGuestPassword('');
    setAwardedGems(lixiMeta?.claimedGems ?? null);

    let disposed = false;
    const bgm = new Audio(BGM_SRC);
    bgm.loop = true;
    bgm.volume = 0.46;
    bgm.muted = audioMutedRef.current;
    bgmRef.current = bgm;

    const resumeOnFirstGesture = () => {
      userInteractedRef.current = true;
      if (disposed || !bgmRef.current || audioMutedRef.current) return;
      if (bgmRef.current.paused) {
        void bgmRef.current.play().catch(() => {});
      }
    };

    void bgm
      .play()
      .then(() => {
        userInteractedRef.current = true;
      })
      .catch(() => {
        window.addEventListener('pointerdown', resumeOnFirstGesture, { capture: true, once: true });
        window.addEventListener('keydown', resumeOnFirstGesture, { capture: true, once: true });
        window.addEventListener('touchstart', resumeOnFirstGesture, { capture: true, once: true });
      });

    return () => {
      disposed = true;
      window.removeEventListener('pointerdown', resumeOnFirstGesture, { capture: true });
      window.removeEventListener('keydown', resumeOnFirstGesture, { capture: true });
      window.removeEventListener('touchstart', resumeOnFirstGesture, { capture: true });
      stopAllModalAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (bgmRef.current) {
      bgmRef.current.muted = audioMuted;
      if (!audioMuted && bgmRef.current.paused) {
        void bgmRef.current.play().catch(() => {});
      }
    }
  }, [audioMuted]);

  const handleCloseModal = useCallback(() => {
    stopAllModalAudio();
    onClose();
  }, [onClose, stopAllModalAudio]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCloseModal, open]);

  // 60fps Continuous Fireworks + 3D Heart-Notched Blossom Petals (Hoa Đào & Hoa Mai) Canvas
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const rockets: RocketParticle[] = [];
    const sparks: SparkParticle[] = [];
    const flashes: SkyFlash[] = [];
    const petals: BlossomPetal[] = [];
    const ribbons: BurstRibbon[] = [];
    let windBoostX = 0;
    let timeTick = 0;
    let ambientCounter = 0;

    const resize = () => {
      canvas.width = Math.max(320, window.innerWidth);
      canvas.height = Math.max(320, window.innerHeight);
    };
    resize();
    window.addEventListener('resize', resize);

    const pickPetalKind = (): PetalKind => (Math.random() < 0.56 ? 'sakura' : 'mai');

    const createPetal = (initialRandom = false): BlossomPetal => ({
      x: initialRandom
        ? Math.random() * canvas.width
        : -30 + Math.random() * (canvas.width * 0.92),
      y: initialRandom ? Math.random() * canvas.height : -20 - Math.random() * 50,
      size: 8 + Math.random() * 7.5,
      vx: 0.55 + Math.random() * 0.95,
      vy: 0.65 + Math.random() * 0.9,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.032,
      spin3D: Math.random() * Math.PI * 2,
      vspin3D: 0.032 + Math.random() * 0.042,
      swayPhase: Math.random() * Math.PI * 2,
      kind: pickPetalKind(),
    });

    const petalCount = reducedMotion ? 16 : 42;
    for (let i = 0; i < petalCount; i += 1) {
      petals.push(createPetal(true));
    }

    const burstFirework = (
      x: number,
      y: number,
      palette: readonly [string, string, string],
      style: FireworkStyle,
      withSound: boolean,
    ) => {
      if (withSound) {
        playRealFireworkMp3(0.32);
      }
      flashes.push({ x, y, r: 95, color: palette[0], alpha: 0.34 });

      const count = reducedMotion ? 24 : style === 'doubleRing' ? 66 : 54;
      for (let i = 0; i < count; i += 1) {
        const isInner = style === 'doubleRing' && i % 2 === 1;
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.08;
        const baseSpd = isInner ? 2.3 : style === 'willow' ? 3.5 : 4.2;
        const speed = baseSpd * (0.72 + Math.random() * 0.44);
        sparks.push({
          x,
          y,
          trail: [{ x, y }],
          maxTrail: style === 'willow' ? 11 : 7,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          drag: style === 'willow' ? 0.973 : 0.963,
          gravity: style === 'willow' ? 0.066 : 0.048,
          color: palette[i % palette.length],
          alpha: 1,
          decay: style === 'willow' ? 0.011 : 0.0145,
          glitter: style === 'willow' || i % 4 === 0,
        });
      }
    };

    const launchRocketTo = (tx: number, ty: number, withSound: boolean) => {
      const sx = canvas.width * (0.1 + Math.random() * 0.8);
      const sy = canvas.height + 6;
      const frames = 25 + Math.floor(Math.random() * 9);
      const palette = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
      const styles: FireworkStyle[] = ['chrysanthemum', 'willow', 'doubleRing'];
      const style = styles[Math.floor(Math.random() * styles.length)];
      rockets.push({
        x: sx,
        y: sy,
        trail: [{ x: sx, y: sy }],
        vx: (tx - sx) / frames,
        vy: (ty - sy) / frames,
        frames,
        palette,
        style,
        withSound,
      });
      if (withSound) {
        playRocketWhistleSfx();
      }
    };

    const launchAmbientFirework = () => {
      ambientCounter += 1;
      const r = Math.random();
      let tx: number;
      if (r < 0.42) tx = canvas.width * (0.08 + Math.random() * 0.25);
      else if (r < 0.84) tx = canvas.width * (0.67 + Math.random() * 0.25);
      else tx = canvas.width * (0.35 + Math.random() * 0.3);
      const ty = canvas.height * (0.1 + Math.random() * 0.28);
      const playSfx = userInteractedRef.current && ambientCounter % 2 === 0;
      launchRocketTo(tx, ty, playSfx);
    };

    const fireDualCelebrationCannons = () => {
      const emitSide = (normX: number, dirX: number) => {
        const x = canvas.width * normX;
        const y = canvas.height * 0.86;
        for (let i = 0; i < 34; i += 1) {
          const ang = (dirX > 0 ? -0.96 : -2.18) + (Math.random() - 0.5) * 0.68;
          const spd = 4.5 + Math.random() * 6.5;
          ribbons.push({
            x,
            y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 0.28,
            isPetal: i % 2 === 0,
            kind: pickPetalKind(),
            color: i % 3 === 0 ? '#FFD166' : '#FF4D6D',
            life: 1.3,
          });
        }
      };
      emitSide(0.12, 1);
      emitSide(0.88, -1);
      windBoostX = 2.6;
    };

    const fireGrandSalvo = () => {
      launchRocketTo(canvas.width * 0.18, canvas.height * 0.22, true);
      const t1 = window.setTimeout(
        () => launchRocketTo(canvas.width * 0.82, canvas.height * 0.2, true),
        170,
      );
      const t2 = window.setTimeout(
        () => launchRocketTo(canvas.width * 0.5, canvas.height * 0.14, true),
        340,
      );
      salvoTimersRef.current.push(t1, t2);
      windBoostX = 2.5;
    };

    grandSalvoFnRef.current = fireGrandSalvo;
    envelopeBurstFnRef.current = () => {
      fireDualCelebrationCannons();
      const t0 = window.setTimeout(() => fireGrandSalvo(), 160);
      salvoTimersRef.current.push(t0);
    };

    burstFirework(
      canvas.width * 0.18,
      canvas.height * 0.24,
      FIREWORK_PALETTES[0],
      'willow',
      false,
    );
    burstFirework(
      canvas.width * 0.82,
      canvas.height * 0.22,
      FIREWORK_PALETTES[1],
      'doubleRing',
      false,
    );
    launchAmbientFirework();

    const intervalId = window.setInterval(() => {
      if (!document.hidden && rockets.length + sparks.length < 300) {
        launchAmbientFirework();
      }
    }, reducedMotion ? 1600 : 860);

    const handlePointerMove = (ev: PointerEvent) => {
      if (ev.movementX) {
        windBoostX = Math.max(-2.6, Math.min(3.2, windBoostX + ev.movementX * 0.035));
      }
    };

    const handleCanvasClick = (ev: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      userInteractedRef.current = true;
      launchRocketTo(mx, Math.min(my, canvas.height * 0.65), true);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    canvas.addEventListener('click', handleCanvasClick);

    let rafId = 0;
    const render = () => {
      timeTick += 0.02;
      windBoostX *= 0.96;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.globalCompositeOperation = 'lighter';
      for (let i = flashes.length - 1; i >= 0; i -= 1) {
        const f = flashes[i];
        const g = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, f.r);
        g.addColorStop(0, f.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = f.alpha;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
        f.alpha -= 0.026;
        f.r += 2.4;
        if (f.alpha <= 0) flashes.splice(i, 1);
      }

      for (let i = rockets.length - 1; i >= 0; i -= 1) {
        const r = rockets[i];
        r.x += r.vx;
        r.y += r.vy;
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 7) r.trail.shift();

        ctx.beginPath();
        r.trail.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.strokeStyle = r.palette[0];
        ctx.globalAlpha = 0.92;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        r.frames -= 1;
        if (r.frames <= 0) {
          burstFirework(r.x, r.y, r.palette, r.style, r.withSound);
          rockets.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i];
        s.vx *= s.drag;
        s.vy = s.vy * s.drag + s.gravity;
        s.x += s.vx;
        s.y += s.vy;
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > s.maxTrail) s.trail.shift();
        s.alpha -= s.decay;
        if (s.alpha <= 0) {
          sparks.splice(i, 1);
          continue;
        }

        const flicker =
          s.glitter && s.alpha < 0.65
            ? 0.45 + 0.55 * Math.abs(Math.sin(timeTick * 18 + i))
            : 1;
        ctx.beginPath();
        s.trail.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = Math.max(0, s.alpha * flicker);
        ctx.lineWidth = 2.15;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      const breeze = Math.sin(timeTick * 0.85) * 0.48 + windBoostX;
      for (let i = 0; i < petals.length; i += 1) {
        const p = petals[i];
        p.swayPhase += 0.03;
        p.x += p.vx + Math.sin(p.swayPhase) * 0.55 + breeze;
        p.y += p.vy + Math.cos(p.swayPhase * 0.8) * 0.2;
        p.rot += p.vrot + breeze * 0.009;
        p.spin3D += p.vspin3D;

        if (p.y > canvas.height + 24 || p.x > canvas.width + 36 || p.x < -48) {
          Object.assign(p, createPetal(false));
          if (breeze > 0.6 && Math.random() < 0.45) {
            p.x = -18;
            p.y = Math.random() * canvas.height * 0.78;
          }
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        const tiltScale = 0.26 + 0.74 * Math.abs(Math.cos(p.spin3D));
        ctx.scale(tiltScale, 1);
        drawHeartNotchedPetal(ctx, p.size, p.kind);
        ctx.restore();
      }

      for (let i = ribbons.length - 1; i >= 0; i -= 1) {
        const rb = ribbons[i];
        rb.vx *= 0.985;
        rb.vy = rb.vy * 0.985 + 0.12;
        rb.x += rb.vx;
        rb.y += rb.vy;
        rb.rot += rb.vrot;
        rb.life -= 0.012;
        if (rb.life <= 0) {
          ribbons.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(rb.x, rb.y);
        ctx.rotate(rb.rot);
        ctx.globalAlpha = Math.min(1, rb.life);
        if (rb.isPetal) {
          drawHeartNotchedPetal(ctx, 9, rb.kind);
        } else {
          ctx.fillStyle = rb.color;
          ctx.fillRect(-4, -2.5, 8, 5);
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.clearInterval(intervalId);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('click', handleCanvasClick);
      grandSalvoFnRef.current = null;
      envelopeBurstFnRef.current = null;
    };
  }, [open, playRealFireworkMp3, playRocketWhistleSfx]);

  const executeOpenAndClaim = async () => {
    if (claiming) return;
    userInteractedRef.current = true;
    if (bgmRef.current && bgmRef.current.paused && !audioMutedRef.current) {
      void bgmRef.current.play().catch(() => {});
    }

    if (envelopeOpened || alreadyClaimed) {
      setEnvelopeOpened(true);
      playEnvelopeAndScrollUnfurlSfx();
      playSpringWindChimeSfx();
      envelopeBurstFnRef.current?.();
      return;
    }

    if (!isAccountSecured) {
      setShowSecurityStep(true);
      setErrorVi(null);
      return;
    }

    setClaiming(true);
    setErrorVi(null);
    try {
      const res = await onClaimMilestone('newyear_lixi_2027');
      if (res.addedGems > 0) {
        setAwardedGems(res.addedGems);
      }
      setEnvelopeOpened(true);
      playEnvelopeAndScrollUnfurlSfx();
      playSpringWindChimeSfx();
      envelopeBurstFnRef.current?.();
    } catch (err) {
      setErrorVi(
        err instanceof Error
          ? err.message
          : 'Không thể mở Lì Xì lúc này — vui lòng bấm thử lại.',
      );
    } finally {
      setClaiming(false);
    }
  };

  const handleSaveSecurityAndClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (claiming) return;
    const u = guestUsername.trim();
    const p = guestPassword;
    if (u.length < 3) {
      setErrorVi('Tên đăng nhập cần từ 3 ký tự trở lên.');
      return;
    }
    if (p.length < 6) {
      setErrorVi('Mật khẩu cần tối thiểu 6 ký tự để bảo vệ ví Gem.');
      return;
    }
    setClaiming(true);
    setErrorVi(null);
    try {
      await onUpgradeGuestAccount({
        username: u,
        newPassword: p,
        displayName: user.displayName,
      });
      setShowSecurityStep(false);
      const res = await onClaimMilestone('newyear_lixi_2027');
      if (res.addedGems > 0) {
        setAwardedGems(res.addedGems);
      }
      setEnvelopeOpened(true);
      playEnvelopeAndScrollUnfurlSfx();
      playSpringWindChimeSfx();
      envelopeBurstFnRef.current?.();
    } catch (err) {
      setErrorVi(
        err instanceof Error ? err.message : 'Không thể lưu tài khoản & mở Lì Xì lúc này.',
      );
    } finally {
      setClaiming(false);
    }
  };

  if (!open) return null;

  return (
    <div
      data-testid="newyear-2027-lixi-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Quà Lì Xì Đầu Năm Mới 2027"
      className="fixed inset-0 z-[75] flex flex-col items-center justify-center overflow-hidden select-none"
      style={{
        background:
          'radial-gradient(circle at 50% 24%, rgba(62, 14, 24, 0.94) 0%, rgba(20, 12, 22, 0.96) 58%, rgba(9, 8, 13, 0.98) 100%)',
      }}
    >
      <style>{`
        @keyframes ctTetLanternSway {
          0%, 100% { transform: translateX(-50%) rotate(-5deg); }
          50% { transform: translateX(-50%) rotate(5deg); }
        }
      `}</style>

      {/* Full-Viewport Fireworks & 3D Sakura/Mai Blossom Petals Canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full cursor-pointer"
      />

      {/* Top-Right HUD Controls ONLY (Top-Left 'KHAI XUÂN ĐẦU NĂM' pill removed per user request) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 mx-auto flex w-full max-w-6xl items-center justify-end px-4 pt-4 sm:px-6">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            data-testid="newyear-lixi-music-toggle"
            onClick={() => setAudioMuted((m) => !m)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#F6C453]/35 bg-[#1B1014]/85 px-3 py-1.5 text-xs font-bold text-[#FFF3C4] shadow-lg backdrop-blur transition hover:border-[#FDE68A] hover:bg-[#2A151B]"
            title={audioMuted ? 'Bật nhạc xuân & hiệu ứng' : 'Tắt tiếng tạm thời'}
          >
            {audioMuted ? (
              <>
                <VolumeX className="h-3.5 w-3.5 text-[#FCA5A5]" />
                <span className="hidden sm:inline">Nhạc Xuân: TẮT</span>
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5 text-[#FDE68A]" />
                <span className="hidden sm:inline">Nhạc Xuân: BẬT</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="newyear-lixi-close-top-btn"
            aria-label="Đóng Lì Xì"
            onClick={handleCloseModal}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#1B1014]/85 text-[#F3EFEA] shadow-lg backdrop-blur transition hover:border-[#F6C453] hover:bg-[#2D161C] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Stage Shifted Slightly Higher (-mt-7 sm:-mt-9) + Flanked by 4 Unrolling Imperial Scrolls */}
      <div className="pointer-events-none relative z-10 -mt-6 flex w-full max-w-6xl flex-col items-center px-3 sm:-mt-8 sm:px-6">
        {/* Heading Block — Guaranteed Clear Above Opened Flap & Reward Slip */}
        <div className="text-center">
          <h2 className="text-xl font-black tracking-tight text-[#FFF7D6] drop-shadow-[0_2px_12px_rgba(245,158,11,0.35)] sm:text-2xl">
            {envelopeOpened ? 'Lộc Xuân Đã Vào Ví!' : 'Quà Lì Xì Đầu Năm Mới 2027'}
          </h2>
          <p className="mt-1 text-xs font-medium text-[#F5D9B8]/85 sm:text-sm">
            {envelopeOpened
              ? `Chúc ${user.displayName} năm mới khai cuộc sáng suốt, vạn ván đại thắng!`
              : 'Dành tặng riêng kỳ thủ DuckChess đăng nhập ngày 01/01/2027'}
          </p>
        </div>

        {/* 5-Column Stage on Tablet/Desktop: [2 Left Scrolls] — [3D Lì Xì Envelope] — [2 Right Scrolls] */}
        <div className="mt-4 flex w-full items-center justify-center gap-4 md:gap-7 lg:gap-11">
          {/* Left Pair of Unrolling Scrolls (Desktop/Tablet) */}
          <div className="hidden md:flex md:items-start md:gap-3.5 lg:gap-5">
            {LEFT_COUPLET_SCROLLS.map((spec) => (
              <ImperialTetScroll
                key={spec.id}
                spec={spec}
                unrolled={envelopeOpened}
              />
            ))}
          </div>

          {/* Center Interactive 3D Lì Xì Envelope (With Clean Headroom & Fixed Flap Z-Order!) */}
          <div className="flex flex-col items-center">
            <div
              className="pointer-events-auto relative h-[256px] w-[220px] cursor-pointer transition-all duration-500 hover:scale-[1.02]"
              style={{
                perspective: '1050px',
                marginTop: envelopeOpened ? '86px' : '22px',
              }}
              onClick={() => {
                if (!showSecurityStep) {
                  void executeOpenAndClaim();
                }
              }}
            >
              {/* Ambient Golden Halo */}
              <div
                className="pointer-events-none absolute -inset-5 rounded-3xl opacity-75 blur-2xl transition-opacity duration-500"
                style={{
                  background: envelopeOpened
                    ? 'radial-gradient(circle, rgba(253,224,71,0.55) 0%, rgba(225,29,72,0.18) 70%, transparent 100%)'
                    : 'radial-gradient(circle, rgba(245,158,11,0.34) 0%, rgba(190,18,60,0.15) 70%, transparent 100%)',
                }}
              />

              {/* Opened Flap Back-Lining (z-[4] BEHIND the reward card so it NEVER covers +Gems or heading!) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 rounded-b-2xl"
                style={{
                  height: '82px',
                  zIndex: 4,
                  background: 'linear-gradient(0deg, #7A0910 0%, #A31019 100%)',
                  clipPath: 'polygon(0 100%, 100% 100%, 100% 58%, 50% 0, 0 58%)',
                  transformOrigin: 'bottom center',
                  opacity: envelopeOpened ? 1 : 0,
                  transform: envelopeOpened
                    ? 'translateY(-81px) scaleY(1)'
                    : 'translateY(-81px) scaleY(0.05)',
                  transition:
                    'transform 0.48s cubic-bezier(0.22, 1, 0.36, 1) 0.08s, opacity 0.2s ease 0.08s',
                }}
              />

              {/* Envelope Back Wall */}
              <div
                className="absolute inset-0 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.72)]"
                style={{
                  zIndex: 6,
                  background: 'linear-gradient(180deg, #8A0C14 0%, #64060C 100%)',
                  border: '2px solid #F6C453',
                }}
              />

              {/* Sliding Golden Blessing & +Gems Slip (z-[15]: strictly IN FRONT OF opened flap z-[4] & BEHIND front pocket z-[20]!) */}
              <div
                data-testid="newyear-lixi-reward-card"
                className="absolute inset-x-3 top-3 rounded-xl px-3 py-3 text-center shadow-2xl"
                style={{
                  zIndex: 15,
                  background: 'linear-gradient(180deg, #FFFDF5 0%, #FDE69E 100%)',
                  border: '1.5px solid #D9941A',
                  color: '#7C1016',
                  opacity: envelopeOpened ? 1 : 0,
                  pointerEvents: envelopeOpened ? 'auto' : 'none',
                  transform: envelopeOpened
                    ? 'translateY(-76px) scale(1.03)'
                    : 'translateY(18px) scale(0.94)',
                  transition:
                    'transform 0.58s cubic-bezier(0.22, 1, 0.36, 1) 0.14s, opacity 0.28s ease 0.1s',
                }}
              >
                <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#B45309]">
                  Chúc Mừng Năm Mới
                </div>
                <div className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-full border border-[#F59E0B]/45 bg-[#FFF8DC] px-3 py-1 text-xl font-black text-[#BE123C] shadow-inner">
                  <span>+{displayAwardedGems ?? ''}</span>
                  <GemCrystalIcon className="h-5 w-5" />
                  <span className="text-sm font-extrabold">Gems</span>
                </div>
                <div className="mt-1.5 text-[11.5px] font-bold text-[#78350F]">
                  Tấn tài tấn lộc · Đắc thắng 2027
                </div>
              </div>

              {/* Front Lacquer Pocket (z-[20]) — NO random range revealed! */}
              <div
                className="absolute inset-x-0 bottom-0 flex h-[178px] flex-col items-center justify-end overflow-hidden rounded-b-2xl pb-4"
                style={{
                  zIndex: 20,
                  background:
                    'linear-gradient(165deg, #E11D2A 0%, #B9101C 58%, #880912 100%)',
                  border: '2px solid #F6C453',
                  borderTop: '1px solid rgba(255, 224, 140, 0.55)',
                }}
              >
                <div
                  className="pointer-events-none absolute -bottom-12 h-32 w-32 rounded-full opacity-15"
                  style={{ border: '4px solid #FFD86B' }}
                />
                <div
                  className="pointer-events-none absolute top-4 h-11 w-11 rotate-45 rounded-lg opacity-15"
                  style={{ border: '2px solid #FFD86B' }}
                />

                <div className="text-xs font-black uppercase tracking-[0.2em] text-[#FDE68A]">
                  DUCKCHESS 2027
                </div>
                <div className="mt-1 rounded-full bg-black/25 px-3 py-1 text-xs font-bold text-[#FFF3C4]">
                  {claiming
                    ? 'Đang mở lộc xuân...'
                    : envelopeOpened
                      ? `Số dư ví: ${status?.balance ?? displayAwardedGems ?? 0} Gems`
                      : 'Chạm phong bao để mở'}
                </div>
              </div>

              {/* Closed Front Top Flap (Folds up to 90deg and hands off cleanly to back-lining z-[4] so it NEVER blocks the card!) */}
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-[104px] rounded-t-2xl"
                style={{
                  zIndex: 30,
                  background: 'linear-gradient(180deg, #F42A38 0%, #C61420 100%)',
                  clipPath: 'polygon(0 0, 100% 0, 100% 42%, 50% 100%, 0 42%)',
                  borderTop: '2px solid #F6C453',
                  transformOrigin: 'top center',
                  opacity: envelopeOpened ? 0 : 1,
                  transform: envelopeOpened ? 'rotateX(95deg)' : 'rotateX(0deg)',
                  transition:
                    'transform 0.26s ease-in, opacity 0.12s ease 0.18s',
                }}
              />

              {/* Gold Wax Seal Button */}
              <button
                type="button"
                data-testid="newyear-open-lixi-seal-btn"
                disabled={claiming}
                onClick={(e) => {
                  e.stopPropagation();
                  void executeOpenAndClaim();
                }}
                className="absolute left-1/2 top-[96px] z-40 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full text-[#7F1017] shadow-[0_0_22px_rgba(255,209,102,0.75)] transition-all duration-300 hover:scale-110 disabled:opacity-75"
                style={{
                  background:
                    'radial-gradient(circle at 32% 30%, #FFF6C2 0%, #F5B82E 58%, #C2780C 100%)',
                  border: '2.5px solid #FFF8DC',
                  opacity: envelopeOpened ? 0 : 1,
                  pointerEvents: envelopeOpened ? 'none' : 'auto',
                  transform: envelopeOpened
                    ? 'translate(-50%, -50%) scale(1.45) rotate(120deg)'
                    : 'translate(-50%, -50%) scale(1)',
                }}
              >
                {claiming ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[#7F1017]" />
                ) : (
                  <>
                    <span className="text-[11px] font-black leading-none tracking-tight">
                      LỘC 2027
                    </span>
                    <span className="mt-0.5 text-xs font-black leading-none">MỞ</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right Pair of Unrolling Scrolls (Desktop/Tablet) */}
          <div className="hidden md:flex md:items-start md:gap-3.5 lg:gap-5">
            {RIGHT_COUPLET_SCROLLS.map((spec) => (
              <ImperialTetScroll
                key={spec.id}
                spec={spec}
                unrolled={envelopeOpened}
              />
            ))}
          </div>
        </div>

        {/* Mobile Compact 4-Scroll Row (On < 768px screens when opened) */}
        {envelopeOpened && (
          <div className="mt-3 flex items-start justify-center gap-2 md:hidden">
            {[...LEFT_COUPLET_SCROLLS, ...RIGHT_COUPLET_SCROLLS].map((spec) => (
              <ImperialTetScroll
                key={`mob-${spec.id}`}
                spec={spec}
                unrolled={envelopeOpened}
                compact
              />
            ))}
          </div>
        )}

        {/* Inline Account Protection Prompt for Unsecured Quick/Guest Accounts */}
        {showSecurityStep && !envelopeOpened && (
          <form
            onSubmit={(e) => void handleSaveSecurityAndClaim(e)}
            className="pointer-events-auto mt-4 w-full max-w-sm rounded-2xl border border-[#F6C453]/45 bg-[#1B1114]/95 p-4 text-left shadow-2xl backdrop-blur"
          >
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#FDE68A]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#81B64C]" />
              <span>Đặt mật khẩu lưu ví để mở Lì Xì Đầu Năm</span>
            </div>
            <div className="mt-2.5 space-y-2">
              <input
                type="text"
                value={guestUsername}
                onChange={(e) => setGuestUsername(e.target.value)}
                placeholder="Tên đăng nhập (vd: kythu2027)"
                autoComplete="username"
                className="w-full rounded-xl border border-[#3E2C30] bg-[#120B0D] px-3 py-2 text-xs font-semibold text-white placeholder-[#8E7F82] focus:border-[#F6C453] focus:outline-none"
              />
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={guestPassword}
                  onChange={(e) => setGuestPassword(e.target.value)}
                  placeholder="Mật khẩu bảo vệ ví (tối thiểu 6 ký tự)"
                  autoComplete="new-password"
                  className="w-full rounded-xl border border-[#3E2C30] bg-[#120B0D] py-2 pl-3 pr-9 text-xs font-semibold text-white placeholder-[#8E7F82] focus:border-[#F6C453] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A79A9C] hover:text-white"
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              <button
                type="submit"
                disabled={claiming}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#F59E0B] text-xs font-black text-[#451A03] shadow-lg transition hover:brightness-105 disabled:opacity-60"
              >
                {claiming ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Đang lưu & mở Lì Xì...</span>
                  </>
                ) : (
                  <span>Lưu Tài Khoản & Mở Lì Xì Ngay</span>
                )}
              </button>
            </div>
          </form>
        )}

        {/* Error Feedback */}
        {errorVi && (
          <div className="pointer-events-auto mt-3 rounded-xl border border-[#FCA5A5]/40 bg-[#450A0A]/90 px-3.5 py-2 text-center text-xs font-semibold text-[#FECACA] shadow-lg">
            {errorVi}
          </div>
        )}

        {/* Primary Action Footer (NO Gem range disclosed before opening!) */}
        <div className="pointer-events-auto mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {!envelopeOpened ? (
            !showSecurityStep && (
              <button
                type="button"
                data-testid="newyear-open-lixi-primary-btn"
                disabled={claiming}
                onClick={() => void executeOpenAndClaim()}
                className="inline-flex items-center gap-2 rounded-full border border-[#FFF3C4]/65 bg-gradient-to-r from-[#F59E0B] via-[#FDE047] to-[#F59E0B] px-6 py-2.5 text-xs font-black text-[#451A03] shadow-[0_8px_24px_rgba(245,158,11,0.45)] transition hover:scale-[1.03] disabled:opacity-65 sm:text-sm"
              >
                {claiming ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang mở Lì Xì...</span>
                  </>
                ) : (
                  <span>🧧 Mở Lì Xì Đầu Năm</span>
                )}
              </button>
            )
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  playRealFireworkMp3(0.35);
                  grandSalvoFnRef.current?.();
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#F6C453]/45 bg-[#261318]/90 px-4 py-2.5 text-xs font-bold text-[#FDE68A] shadow-lg transition hover:border-[#FDE68A] hover:bg-[#351A21]"
              >
                <span>🎆 Bắn thêm pháo hoa</span>
              </button>

              <button
                type="button"
                data-testid="newyear-close-lixi-finish-btn"
                onClick={handleCloseModal}
                className="inline-flex items-center gap-2 rounded-full border border-[#FFF3C4]/65 bg-gradient-to-r from-[#F59E0B] via-[#FDE047] to-[#F59E0B] px-6 py-2.5 text-xs font-black text-[#451A03] shadow-[0_8px_24px_rgba(245,158,11,0.45)] transition hover:scale-[1.03] sm:text-sm"
              >
                <span>Đóng Lì Xì & Khai Xuân 2027</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
