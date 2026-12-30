import React, { useId, useState } from 'react';
import { Flame, Music, Music2, Sparkles, Timer, Trophy, Undo2, Volume2 } from 'lucide-react';
import { GameIcon } from '@/components/GameIcon';
import { StrawHatMiniEmblem } from '@/components/StrawHatBoardWatermark';
import {
  LUFFY_GEAR_ORDER,
  LUFFY_GEAR_SPECS,
  type LuffyGearPhase,
} from '@/shared/luffyBossConfig';
import type { LuffyBossRaidStatus } from '@/shared/types';
import { playMoveSound } from '@/utils/chessSounds';

export function formatBossCooldownMmSs(totalSec: number): string {
  const s = Math.max(0, Math.ceil(totalSec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

const CHAIN_FLAT_CENTERS = [
  -256, -224, -192, -160, -128, -96, -64, -32, 0, 32, 64, 96, 128, 160, 192, 224, 256,
];
const CHAIN_EDGE_CENTERS = [
  -240, -208, -176, -144, -112, -80, -48, -16, 16, 48, 80, 112, 144, 176, 208, 240,
];

function buildFlatChainLinkPath(cx: number, cy: number): string {
  // Outer stadium: 26x14.4 (rx=7.2), Inner cutout hole: 12.4x4.8 (rx=2.4)
  const ox0 = cx - 5.8;
  const ox1 = cx + 5.8;
  const or = 7.2;
  const ix0 = cx - 3.8;
  const ix1 = cx + 3.8;
  const ir = 2.4;
  return [
    `M ${ox0} ${cy - or}`,
    `H ${ox1}`,
    `A ${or} ${or} 0 0 1 ${ox1} ${cy + or}`,
    `H ${ox0}`,
    `A ${or} ${or} 0 0 1 ${ox0} ${cy - or}`,
    'Z',
    `M ${ix0} ${cy - ir}`,
    `H ${ix1}`,
    `A ${ir} ${ir} 0 0 1 ${ix1} ${cy + ir}`,
    `H ${ix0}`,
    `A ${ir} ${ir} 0 0 1 ${ix0} ${cy - ir}`,
    'Z',
  ].join(' ');
}

const BossChainStrand: React.FC<{
  angleDeg: number;
  flatGradId: string;
  barGradId: string;
  shadowId: string;
}> = ({ angleDeg, flatGradId, barGradId, shadowId }) => (
  <g transform={`rotate(${angleDeg} 230 50)`} filter={`url(#${shadowId})`}>
    {/* Pass 1: Face-on forged steel links with real cutout holes */}
    {CHAIN_FLAT_CENTERS.map((dx) => {
      const cx = 230 + dx;
      return (
        <g key={`flat-${dx}`}>
          <path
            d={buildFlatChainLinkPath(cx, 50)}
            fillRule="evenodd"
            fill={`url(#${flatGradId})`}
            stroke="#090D14"
            strokeWidth="1.25"
          />
          {/* Specular top rim glint */}
          <path
            d={`M ${cx - 5.5} 44.1 H ${cx + 5.5}`}
            stroke="rgba(248,250,252,0.58)"
            strokeWidth="1.15"
            strokeLinecap="round"
          />
        </g>
      );
    })}

    {/* Pass 2: Edge-on cylindrical connector links threading through adjacent holes */}
    {CHAIN_EDGE_CENTERS.map((dx) => {
      const cx = 230 + dx;
      return (
        <g key={`edge-${dx}`}>
          {/* Dark socket depth at both ends where the link plunges into adjacent holes */}
          <circle cx={cx - 8.2} cy={50} r={2.3} fill="#070A0F" opacity="0.85" />
          <circle cx={cx + 8.2} cy={50} r={2.3} fill="#070A0F" opacity="0.85" />
          <rect
            x={cx - 10.2}
            y={46.6}
            width={20.4}
            height={6.8}
            rx={3.4}
            fill={`url(#${barGradId})`}
            stroke="#090D14"
            strokeWidth="1.15"
          />
          <line
            x1={cx - 7.4}
            y1={48.4}
            x2={cx + 7.4}
            y2={48.4}
            stroke="rgba(255,255,255,0.65)"
            strokeWidth="0.95"
            strokeLinecap="round"
          />
        </g>
      );
    })}
  </g>
);

const BOSS_FIRE_EMBERS: ReadonlyArray<{
  leftPct: string;
  sizePx: number;
  dxPx: string;
  dur: string;
  delay: string;
  color: string;
}> = [
  { leftPct: '5%', sizePx: 3.5, dxPx: '12px', dur: '1.9s', delay: '0s', color: '#FDE047' },
  { leftPct: '13%', sizePx: 2.5, dxPx: '-9px', dur: '2.3s', delay: '0.45s', color: '#FB923C' },
  { leftPct: '21%', sizePx: 3, dxPx: '14px', dur: '2.05s', delay: '1.1s', color: '#FBBF24' },
  { leftPct: '33%', sizePx: 2.5, dxPx: '8px', dur: '2.6s', delay: '0.3s', color: '#F97316' },
  { leftPct: '47%', sizePx: 2.5, dxPx: '-11px', dur: '2.4s', delay: '0.9s', color: '#FDE047' },
  { leftPct: '61%', sizePx: 3, dxPx: '10px', dur: '2.15s', delay: '0.2s', color: '#FB923C' },
  { leftPct: '74%', sizePx: 3.5, dxPx: '-14px', dur: '1.85s', delay: '0.7s', color: '#FDE047' },
  { leftPct: '83%', sizePx: 2.5, dxPx: '9px', dur: '2.25s', delay: '1.35s', color: '#F97316' },
  { leftPct: '90%', sizePx: 3.5, dxPx: '-12px', dur: '1.95s', delay: '0.55s', color: '#FEF08A' },
  { leftPct: '95%', sizePx: 2.5, dxPx: '-7px', dur: '2.5s', delay: '1.05s', color: '#FB923C' },
];

const BossBurningFireAura: React.FC = () => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const deepFlameGrad = `bossFlameDeep_${uid}`;
  const midFlameGrad = `bossFlameMid_${uid}`;
  const coreFlameGrad = `bossFlameCore_${uid}`;
  const baseHeatGrad = `bossHeatBase_${uid}`;

  return (
    <div
      data-testid="luffy-boss-fire-aura"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[1] overflow-hidden rounded-2xl select-none"
    >
      {/* Breathing Molten Rim & Under-Glow (GPU opacity-only pulse) */}
      <div
        className="animate-ct-boss-fire-glow absolute inset-0 rounded-2xl"
        style={{
          background:
            'radial-gradient(120% 85% at 10% 100%, rgba(234,88,12,0.44) 0%, rgba(234,88,12,0) 54%), radial-gradient(110% 85% at 92% 100%, rgba(249,115,22,0.46) 0%, rgba(249,115,22,0) 54%), linear-gradient(0deg, rgba(220,38,38,0.34) 0%, rgba(234,88,12,0.12) 38%, rgba(0,0,0,0) 72%)',
          boxShadow: 'inset 0 0 16px rgba(249,115,22,0.32)',
        }}
      />

      {/* Multi-Layered Dancing Vector Flame Tongues */}
      <svg
        viewBox="0 0 460 100"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id={deepFlameGrad} x1="0" y1="100" x2="0" y2="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#DC2626" stopOpacity="0.92" />
            <stop offset="55%" stopColor="#EA580C" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={midFlameGrad} x1="0" y1="100" x2="0" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EA580C" stopOpacity="0.95" />
            <stop offset="52%" stopColor="#F97316" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#FBBF24" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={coreFlameGrad} x1="0" y1="100" x2="0" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.95" />
            <stop offset="58%" stopColor="#FBBF24" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={baseHeatGrad} x1="0" y1="100" x2="0" y2="78" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F97316" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#EA580C" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Continuous hot ember bed along bottom border */}
        <rect x="0" y="80" width="460" height="20" fill={`url(#${baseHeatGrad})`} />

        {/* Tier 1: Tall Deep Crimson-Orange Back Flames (Taller at left avatar & right CTA corners) */}
        <path
          d="M -6 102 C -2 78, 8 60, 14 40 C 19 58, 25 68, 30 52 C 36 66, 44 76, 52 58 C 58 74, 67 80, 76 68 L 84 102 Z"
          fill={`url(#${deepFlameGrad})`}
          className="animate-ct-boss-flame-a"
        />
        <path
          d="M 70 102 C 80 82, 90 74, 98 64 C 106 78, 116 84, 126 70 C 135 83, 146 86, 156 73 L 168 102 Z"
          fill={`url(#${deepFlameGrad})`}
          className="animate-ct-boss-flame-b"
          style={{ animationDelay: '-0.35s' }}
        />
        <path
          d="M 156 102 C 168 85, 180 78, 190 70 C 200 84, 212 86, 224 74 C 236 86, 248 84, 260 72 L 274 102 Z"
          fill={`url(#${deepFlameGrad})`}
          className="animate-ct-boss-flame-a"
          style={{ animationDelay: '-0.7s' }}
        />
        <path
          d="M 264 102 C 276 82, 288 76, 300 66 C 310 80, 322 83, 334 68 C 344 80, 356 76, 366 60 L 378 102 Z"
          fill={`url(#${deepFlameGrad})`}
          className="animate-ct-boss-flame-b"
          style={{ animationDelay: '-0.2s' }}
        />
        <path
          d="M 364 102 C 374 76, 384 64, 394 48 C 402 66, 410 70, 420 50 C 428 66, 438 56, 448 36 C 455 58, 462 74, 468 102 Z"
          fill={`url(#${deepFlameGrad})`}
          className="animate-ct-boss-flame-a"
          style={{ animationDelay: '-0.5s' }}
        />

        {/* Tier 2: Blazing Amber-Tangerine Mid Flames (Counter-phase flicker) */}
        <path
          d="M -2 102 C 4 82, 12 68, 20 54 C 26 72, 34 76, 42 62 C 50 78, 58 82, 68 72 L 76 102 Z"
          fill={`url(#${midFlameGrad})`}
          className="animate-ct-boss-flame-b"
          style={{ animationDelay: '-0.15s' }}
        />
        <path
          d="M 82 102 C 92 86, 104 80, 114 72 C 124 86, 136 88, 148 76 L 160 102 Z"
          fill={`url(#${midFlameGrad})`}
          className="animate-ct-boss-flame-a"
          style={{ animationDelay: '-0.6s' }}
        />
        <path
          d="M 174 102 C 186 88, 198 82, 208 75 C 218 88, 232 88, 244 77 L 258 102 Z"
          fill={`url(#${midFlameGrad})`}
          className="animate-ct-boss-flame-b"
          style={{ animationDelay: '-0.85s' }}
        />
        <path
          d="M 278 102 C 290 86, 304 80, 316 71 C 328 85, 340 84, 352 70 L 366 102 Z"
          fill={`url(#${midFlameGrad})`}
          className="animate-ct-boss-flame-a"
          style={{ animationDelay: '-0.4s' }}
        />
        <path
          d="M 372 102 C 382 80, 394 70, 404 56 C 412 74, 422 74, 432 58 C 440 72, 450 66, 458 52 L 466 102 Z"
          fill={`url(#${midFlameGrad})`}
          className="animate-ct-boss-flame-b"
          style={{ animationDelay: '-0.3s' }}
        />

        {/* Tier 3: White-Hot Golden Flame Cores Along the Rim */}
        <path
          d="M 2 102 C 10 88, 16 78, 24 70 C 30 84, 38 86, 46 76 C 54 88, 62 90, 72 82 L 80 102 Z"
          fill={`url(#${coreFlameGrad})`}
          className="animate-ct-boss-flame-core"
        />
        <path
          d="M 110 102 C 122 90, 134 86, 146 80 C 158 92, 172 92, 184 83 L 198 102 Z"
          fill={`url(#${coreFlameGrad})`}
          className="animate-ct-boss-flame-core"
          style={{ animationDelay: '-0.42s' }}
        />
        <path
          d="M 246 102 C 258 90, 272 86, 284 80 C 296 91, 310 90, 322 82 L 336 102 Z"
          fill={`url(#${coreFlameGrad})`}
          className="animate-ct-boss-flame-core"
          style={{ animationDelay: '-0.22s' }}
        />
        <path
          d="M 380 102 C 390 86, 400 78, 410 68 C 418 84, 428 84, 438 70 C 446 82, 454 78, 460 70 L 465 102 Z"
          fill={`url(#${coreFlameGrad})`}
          className="animate-ct-boss-flame-core"
          style={{ animationDelay: '-0.55s' }}
        />
      </svg>

      {/* Rising Glowing Ember Sparks */}
      {BOSS_FIRE_EMBERS.map((e, idx) => (
        <span
          key={idx}
          className="animate-ct-boss-ember absolute bottom-1 rounded-full"
          style={
            {
              left: e.leftPct,
              width: `${e.sizePx}px`,
              height: `${e.sizePx}px`,
              backgroundColor: e.color,
              boxShadow: `0 0 6px ${e.color}`,
              '--ember-dx': e.dxPx,
              '--ember-dur': e.dur,
              '--ember-delay': e.delay,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};

const BossChainLockOverlay: React.FC<{
  cooldownText: string;
}> = ({ cooldownText }) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const flatGradId = `chainFlat_${uid}`;
  const barGradId = `chainBar_${uid}`;
  const shadowBaseId = `chainShadowA_${uid}`;
  const shadowTopId = `chainShadowB_${uid}`;
  const shackleGradId = `lockShackle_${uid}`;
  const brassGradId = `lockBrass_${uid}`;
  const ironCoreGradId = `lockCore_${uid}`;

  return (
    <div
      data-testid="luffy-boss-chain-lock-overlay"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-2xl select-none"
    >
      {/* Dark iron radial vignette so chains & golden padlock pop cleanly */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(10,12,16,0.66) 0%, rgba(12,13,17,0.46) 55%, rgba(9,10,14,0.74) 100%)',
        }}
      />

      {/* Corner-to-Corner 3D Interlocking Crossed Iron Chains (X) */}
      <svg
        viewBox="0 0 460 100"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={flatGradId} x1="0" y1="42" x2="0" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E2E8F0" />
            <stop offset="28%" stopColor="#94A3B8" />
            <stop offset="68%" stopColor="#475569" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>

          <linearGradient id={barGradId} x1="0" y1="46.5" x2="0" y2="53.5" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="32%" stopColor="#F8FAFC" />
            <stop offset="65%" stopColor="#64748B" />
            <stop offset="100%" stopColor="#0F172A" />
          </linearGradient>

          <filter id={shadowBaseId} x="-10%" y="-30%" width="120%" height="160%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.4" floodColor="#000000" floodOpacity="0.82" />
          </filter>

          <filter id={shadowTopId} x="-10%" y="-30%" width="120%" height="160%">
            <feDropShadow dx="0" dy="4" stdDeviation="3.2" floodColor="#000000" floodOpacity="0.92" />
          </filter>
        </defs>

        <BossChainStrand
          angleDeg={14.5}
          flatGradId={flatGradId}
          barGradId={barGradId}
          shadowId={shadowBaseId}
        />
        <BossChainStrand
          angleDeg={-14.5}
          flatGradId={flatGradId}
          barGradId={barGradId}
          shadowId={shadowTopId}
        />
      </svg>

      {/* Center Forged Padlock & Cooldown Timer Medallion */}
      <div className="relative z-10 flex h-full w-full flex-col items-center justify-center">
        <svg
          width="48"
          height="54"
          viewBox="0 0 48 54"
          className="drop-shadow-[0_6px_14px_rgba(0,0,0,0.92)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={shackleGradId} x1="12" y1="4" x2="36" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="45%" stopColor="#94A3B8" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>

            <linearGradient id={brassGradId} x1="6" y1="20" x2="42" y2="50" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="38%" stopColor="#F59E0B" />
              <stop offset="82%" stopColor="#B45309" />
              <stop offset="100%" stopColor="#78350F" />
            </linearGradient>

            <linearGradient id={ironCoreGradId} x1="10" y1="23" x2="38" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="55%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
          </defs>

          {/* Hardened Steel U-Shackle */}
          <path
            d="M 14.5 23 V 15.5 A 9.5 9.5 0 0 1 33.5 15.5 V 23"
            fill="none"
            stroke="#090D14"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="M 14.5 23 V 15.5 A 9.5 9.5 0 0 1 33.5 15.5 V 23"
            fill="none"
            stroke={`url(#${shackleGradId})`}
            strokeWidth="5.4"
            strokeLinecap="round"
          />
          {/* Shackle specular highlight */}
          <path
            d="M 13.4 20.5 V 15.5 A 10.6 10.6 0 0 1 22.5 5.6"
            fill="none"
            stroke="rgba(255,255,255,0.72)"
            strokeWidth="1.2"
            strokeLinecap="round"
          />

          {/* Heavy Antique-Gold Outer Padlock Body */}
          <rect
            x="7"
            y="20.5"
            width="34"
            height="28.5"
            rx="6.5"
            fill={`url(#${brassGradId})`}
            stroke="#090D14"
            strokeWidth="1.6"
          />

          {/* Recessed Gunmetal Iron Core Plate */}
          <rect
            x="10.2"
            y="23.7"
            width="27.6"
            height="22.1"
            rx="4.2"
            fill={`url(#${ironCoreGradId})`}
            stroke="rgba(253,230,138,0.35)"
            strokeWidth="0.9"
          />

          {/* 4 Corner Forged Rivets */}
          <circle cx="13.2" cy="26.7" r="1.2" fill="#FDE68A" />
          <circle cx="34.8" cy="26.7" r="1.2" fill="#FDE68A" />
          <circle cx="13.2" cy="42.8" r="1.2" fill="#D97706" />
          <circle cx="34.8" cy="42.8" r="1.2" fill="#D97706" />

          {/* Glowing Amber Keyhole */}
          <circle cx="24" cy="32.6" r="3.4" fill="#070A0F" stroke="#F59E0B" strokeWidth="1.1" />
          <path
            d="M 22.5 34.4 L 21.6 41.2 H 26.4 L 25.5 34.4 Z"
            fill="#070A0F"
            stroke="#F59E0B"
            strokeWidth="0.95"
            strokeLinejoin="round"
          />
        </svg>

        {/* Live Countdown Seal Pill Pinned to Padlock Base */}
        <div
          data-testid="luffy-boss-cooldown-badge"
          className="-mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/65 bg-[#12100E]/95 px-2.5 py-0.5 shadow-[0_4px_12px_rgba(0,0,0,0.9)]"
        >
          <Timer className="h-3 w-3 text-[#F59E0B]" />
          <span className="font-mono text-[11px] font-black tracking-wider tabular-nums text-[#FDE68A]">
            {cooldownText}
          </span>
        </div>
      </div>
    </div>
  );
};

export const LuffyBossChallengeCard: React.FC<{
  status: LuffyBossRaidStatus | null;
  liveCooldownSec: number;
  isRaidActive: boolean;
  startingRaid: boolean;
  isLuffyVoiceUnlocked: boolean;
  onStartRaid: () => void;
  errorTextVi?: string | null;
}> = ({
  status,
  liveCooldownSec,
  isRaidActive,
  startingRaid,
  isLuffyVoiceUnlocked,
  onStartRaid,
  errorTextVi,
}) => {
  const coolingDown = liveCooldownSec > 0 && !isRaidActive;
  const isReadyToChallenge = !coolingDown && !isRaidActive;
  const [rattling, setRattling] = useState(false);

  const handleLockedRattle = () => {
    if (!coolingDown) return;
    playMoveSound('wrong');
    setRattling(false);
    window.requestAnimationFrame(() => {
      setRattling(true);
    });
  };

  return (
    <div
      data-testid="luffy-boss-challenge-card"
      onClick={coolingDown ? handleLockedRattle : undefined}
      onAnimationEnd={() => setRattling(false)}
      title={
        coolingDown
          ? `Boss Luffy đang khóa hồi lượt — mở khóa sau ${formatBossCooldownMmSs(liveCooldownSec)}`
          : 'Thách đấu Boss Tiến Hóa Monkey D. Luffy (4 Gear · 5 phút · Cấm đi lại & gợi ý)'
      }
      className={`group relative shrink-0 overflow-hidden rounded-2xl border px-3 py-2.5 transition-all duration-200 ${
        rattling ? 'animate-shake' : ''
      } ${
        coolingDown
          ? 'cursor-not-allowed border-[#475569]/75 bg-[#151619] shadow-[0_10px_26px_rgba(0,0,0,0.6)]'
          : isRaidActive
            ? 'border-[#F59E0B] bg-gradient-to-br from-[#2B1F14] via-[#211A16] to-[#1A1614] shadow-[0_0_22px_rgba(245,158,11,0.25)]'
            : 'border-[#EA580C]/90 bg-[linear-gradient(135deg,#2B160D_0%,#1C130F_50%,#2A140B_100%)] shadow-[0_10px_28px_rgba(0,0,0,0.5),0_0_22px_rgba(234,88,12,0.32),inset_0_1px_0_rgba(254,215,170,0.2)] hover:border-[#FBBF24] hover:shadow-[0_10px_30px_rgba(0,0,0,0.55),0_0_28px_rgba(249,115,22,0.48)]'
      }`}
    >
      {/* Active Burning Fire & Rising Embers Aura when Boss is Ready to Challenge */}
      {isReadyToChallenge && <BossBurningFireAura />}

      {/* Subtle Straw Hat Pirate Watermark in Standalone Boss Card Background */}
      <div className="pointer-events-none absolute -right-3 -top-4 opacity-[0.07] transition-transform duration-300 group-hover:scale-105">
        <StrawHatMiniEmblem accentHex="#F59E0B" className="h-24 w-24" />
      </div>

      {/* Main Boss Raid Card Content (Dims cleanly underneath chains when locked) */}
      <div
        className={`relative z-10 flex items-center justify-between gap-2.5 transition-all duration-200 ${
          coolingDown ? 'opacity-[0.26] saturate-[0.25] contrast-90 select-none' : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border-2 bg-[#14110E] ${
              isReadyToChallenge
                ? 'border-[#FB923C] shadow-[0_0_18px_rgba(249,115,22,0.55)]'
                : 'border-[#F59E0B]/80 shadow-[0_0_16px_rgba(245,158,11,0.24)]'
            }`}
          >
            <img
              src={
                isLuffyVoiceUnlocked
                  ? '/assets/bosses/luffy/gear5-avatar.jpg'
                  : '/assets/bosses/luffy/gear1-avatar.jpg'
              }
              alt="Boss Monkey D. Luffy"
              className="h-full w-full object-cover select-none"
            />
            <span className="absolute inset-x-0 bottom-0 bg-black/80 py-[0.5px] text-center font-mono text-[8px] font-black tracking-wider text-[#FCD34D]">
              4 GEAR
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="shrink-0 whitespace-nowrap rounded border border-[#EA580C]/45 bg-[#EA580C]/20 px-1.5 py-[0.5px] text-[9px] font-black uppercase tracking-wider text-[#FDBA74]">
                Đấu Boss
              </span>
              <span className="truncate whitespace-nowrap font-mono text-[10px] font-bold text-[#A69F95]">
                5P · 4 Gear
              </span>
            </div>

            <div className="mt-0.5 truncate text-[13px] font-black leading-tight tracking-tight text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
              MONKEY D. LUFFY
            </div>

            <div className="mt-1 flex items-center gap-1.5">
              {status?.fullPowerWin ? (
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#F59E0B]/20 px-2 py-[1px] text-[9.5px] font-extrabold text-[#FDE68A] ring-1 ring-[#F59E0B]/50">
                  <Trophy className="h-2.5 w-2.5 shrink-0" />
                  Tứ Hoàng • Voice Luffy
                </span>
              ) : isLuffyVoiceUnlocked ? (
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#81B64C]/20 px-2 py-[1px] text-[9.5px] font-extrabold text-[#A7DC74] ring-1 ring-[#81B64C]/40">
                  Đã nhận: Voice Luffy
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#F59E0B]/15 px-2 py-[1px] text-[9.5px] font-extrabold text-[#FCD34D] ring-1 ring-[#F59E0B]/40">
                  <Volume2 className="h-2.5 w-2.5 shrink-0 text-[#F59E0B]" />
                  <span>Voice Luffy + 5</span>
                  <img
                    src="/assets/icons/gem.png"
                    alt="Gem"
                    className="h-3 w-3 shrink-0 object-contain select-none"
                  />
                </span>
              )}
            </div>
          </div>
        </div>

        {!isRaidActive && (
          <button
            type="button"
            data-testid="start-luffy-boss-raid-btn"
            disabled={coolingDown || startingRaid}
            onClick={(e) => {
              if (coolingDown) {
                e.stopPropagation();
                handleLockedRattle();
                return;
              }
              onStartRaid();
            }}
            className={`shrink-0 inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-[11.5px] font-black transition ${
              coolingDown
                ? 'pointer-events-none border border-[#3A3632] bg-[#1A1917] text-[#9E9B95]'
                : 'bg-gradient-to-r from-[#EA580C] via-[#F97316] to-[#F59E0B] text-[#14100C] shadow-[0_4px_14px_rgba(234,88,12,0.45)] hover:brightness-110 active:translate-y-[1px]'
            }`}
          >
            {startingRaid ? (
              <span>Đang mở...</span>
            ) : (
              <>
                <Flame className="h-3.5 w-3.5 fill-current animate-ct-boss-flame-core" />
                <span>Khiêu Chiến</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Heavy 3D Crossed Iron Chains + Forged Padlock Seal when on 10-minute Cooldown */}
      {coolingDown && (
        <BossChainLockOverlay cooldownText={formatBossCooldownMmSs(liveCooldownSec)} />
      )}

      {errorTextVi && !coolingDown && (
        <p className="relative z-10 mt-2 rounded-lg bg-[#EF4444]/15 px-2.5 py-1 text-[10.5px] font-bold text-[#FCA5A5]">
          {errorTextVi}
        </p>
      )}
    </div>
  );
};

export const LuffyBossActivePanel: React.FC<{
  currentGear: LuffyGearPhase;
  gearElos: { 1: number; 3: number; 4: number; 5: number };
  fullMovesPlayed: number;
  drumsMuted: boolean;
  onToggleDrumsMute: () => void;
  onClickLockedAid: () => void;
}> = ({
  currentGear,
  gearElos,
  fullMovesPlayed,
  drumsMuted,
  onToggleDrumsMute,
  onClickLockedAid,
}) => {
  const activeSpec = LUFFY_GEAR_SPECS[currentGear];
  const nextGear: LuffyGearPhase | null =
    currentGear === 1 ? 3 : currentGear === 3 ? 4 : currentGear === 4 ? 5 : null;
  const movesUntilNext =
    nextGear !== null
      ? Math.max(1, LUFFY_GEAR_SPECS[nextGear].unlockMove - fullMovesPlayed)
      : 0;

  return (
    <div
      data-testid="luffy-boss-active-panel"
      className="shrink-0 space-y-2 rounded-xl border p-2.5 transition-all"
      style={{
        borderColor: activeSpec.accentHex,
        backgroundColor: '#1B1816',
        boxShadow: `0 0 18px ${activeSpec.glowRgba}`,
      }}
    >
      {/* 4 Gear Nodes Evolution Track */}
      <div className="flex items-center justify-between gap-1">
        <span
          className="text-[10.5px] font-black uppercase tracking-wider"
          style={{ color: activeSpec.accentHex }}
        >
          {activeSpec.nameVi} • {gearElos[currentGear]} Elo
        </span>
        <span className="text-[10px] font-bold text-[#CFCBC4]">
          {nextGear
            ? `Còn ${movesUntilNext} nước → ${LUFFY_GEAR_SPECS[nextGear].shortVi} (${gearElos[nextGear]})`
            : 'Đỉnh cao Thức Tỉnh Nika!'}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {LUFFY_GEAR_ORDER.map((g) => {
          const spec = LUFFY_GEAR_SPECS[g];
          const reached = currentGear >= g;
          const isCurrent = currentGear === g;
          return (
            <div
              key={g}
              className={`relative flex items-center gap-1.5 rounded-lg border px-1.5 py-1 transition-all ${
                isCurrent
                  ? 'bg-white/10 scale-[1.02]'
                  : reached
                    ? 'bg-white/5 opacity-85'
                    : 'border-[#2E2C29] bg-[#141311] opacity-45'
              }`}
              style={{
                borderColor: isCurrent ? spec.accentHex : reached ? `${spec.accentHex}66` : undefined,
              }}
            >
              <img
                src={spec.avatarSrc}
                alt={spec.shortVi}
                className="h-6 w-6 shrink-0 rounded-md object-cover"
              />
              <div className="min-w-0 leading-tight">
                <div className="truncate text-[9.5px] font-black text-white">{spec.shortVi}</div>
                <div className="font-mono text-[8.5px] font-bold text-[#CFCBC4]">{gearElos[g]}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Hardcore Boss Locked Aids + Gear 5 Drums Toggle */}
      <div className="flex items-center gap-1.5 pt-0.5">
        <button
          type="button"
          data-testid="boss-locked-undo-btn"
          onClick={onClickLockedAid}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#3B3936] bg-[#262320] px-2 py-1.5 text-[10.5px] font-bold text-[#E5E4E2] transition hover:border-[#81B64C] hover:text-white"
        >
          <Undo2 className="h-3 w-3 text-[#81B64C]" />
          <span>Đi lại 1 lượt</span>
        </button>
        <button
          type="button"
          data-testid="boss-locked-hint-btn"
          onClick={onClickLockedAid}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#3B3936] bg-[#262320] px-2 py-1.5 text-[10.5px] font-bold text-[#FFE29A] transition hover:border-[#F5C563] hover:text-white"
        >
          <GameIcon name="light-bulb" className="h-3 w-3 text-[#F5C563]" />
          <span>Gợi ý nước đi</span>
        </button>

        {currentGear === 5 && (
          <button
            type="button"
            data-testid="boss-gear5-drums-toggle"
            onClick={onToggleDrumsMute}
            title={drumsMuted ? 'Bật nhạc Trống Giải Phóng Gear 5' : 'Tắt nhạc Trống Giải Phóng Gear 5'}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[10.5px] font-extrabold transition ${
              !drumsMuted
                ? 'border-[#C084FC] bg-[#3B1F54] text-[#F3E8FF]'
                : 'border-[#3A3530] bg-[#24211E] text-[#8E8C88]'
            }`}
          >
            {!drumsMuted ? <Music className="h-3 w-3 animate-pulse" /> : <Music2 className="h-3 w-3" />}
            <span>Trống Nika</span>
          </button>
        )}
      </div>
    </div>
  );
};

export const LuffyGearTransformOverlay: React.FC<{
  gear: LuffyGearPhase;
  prevElo: number;
  nextElo: number;
}> = ({ gear, prevElo, nextElo }) => {
  const spec = LUFFY_GEAR_SPECS[gear];
  const isGear5 = gear === 5;
  const isGear4 = gear === 4;

  return (
    <div
      data-testid={`luffy-gear-transform-overlay-${gear}`}
      className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden rounded-xl p-4"
    >
      {/* Flash backdrop */}
      <div
        className="absolute inset-0 animate-pulse"
        style={{
          background: isGear5
            ? 'radial-gradient(circle at center, rgba(216,180,254,0.42) 0%, rgba(30,18,48,0.84) 75%)'
            : isGear4
              ? 'radial-gradient(circle at center, rgba(239,68,68,0.40) 0%, rgba(28,10,12,0.84) 75%)'
              : 'radial-gradient(circle at center, rgba(251,113,133,0.36) 0%, rgba(32,16,14,0.82) 75%)',
        }}
      />

      {/* Cinematic Center Banner */}
      <div
        className="relative flex max-w-md flex-col items-center rounded-2xl border-2 bg-[#161312]/95 px-6 py-4 text-center shadow-2xl backdrop-blur-md animate-bounce"
        style={{
          animationDuration: '1.4s',
          borderColor: spec.accentHex,
          boxShadow: `0 0 42px ${spec.glowRgba}`,
        }}
      >
        <span
          className="mb-1.5 inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-[#14110E]"
          style={{ backgroundColor: spec.accentHex }}
        >
          <Sparkles className="h-3 w-3" />
          BOSS TIẾN HÓA SỨC MẠNH • ĐỒNG HỒ TẠM DỪNG
        </span>

        <div
          className="my-1.5 h-32 w-32 overflow-hidden rounded-2xl border-2 shadow-xl"
          style={{ borderColor: spec.accentHex }}
        >
          <img
            src={spec.bannerSrc}
            alt={spec.nameVi}
            className="h-full w-full object-cover select-none"
          />
        </div>

        <h3 className="text-xl font-black tracking-tight text-white drop-shadow">
          {spec.nameVi.toUpperCase()}
        </h3>
        <p className="text-xs font-bold" style={{ color: spec.accentHex }}>
          {spec.titleVi}
        </p>

        <div className="mt-2 inline-flex items-center gap-2 rounded-xl border border-white/15 bg-black/60 px-3.5 py-1 font-mono text-sm font-black text-white">
          <span className="text-[#9E9B95] line-through">{prevElo}</span>
          <span style={{ color: spec.accentHex }}>⚡ {nextElo} ELO</span>
        </div>
      </div>
    </div>
  );
};

export const LuffyVictoryRewardModal: React.FC<{
  earnedFullPowerBadge: boolean;
  gemsAwarded?: number;
  messageVi: string;
  onEquipLuffyVoiceNow: () => void;
  onClose: () => void;
}> = ({ earnedFullPowerBadge, gemsAwarded = 0, messageVi, onEquipLuffyVoiceNow, onClose }) => {
  return (
    <div
      data-testid="luffy-victory-reward-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border-2 border-[#F59E0B] bg-gradient-to-b from-[#2C1F14] via-[#1F1A16] to-[#161412] p-6 text-center shadow-[0_0_50px_rgba(245,158,11,0.35)]">
        <div className="mx-auto mb-3 flex h-28 w-28 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#FCD34D] shadow-xl">
          <img
            src="/assets/bosses/luffy/gear5-avatar.jpg"
            alt="Thuyền Trưởng Luffy"
            className="h-full w-full object-cover"
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F59E0B]/20 px-3 py-1 text-xs font-black text-[#FDE68A] ring-1 ring-[#F59E0B]/50">
            <GameIcon name="trophy-cup" className="h-3.5 w-3.5 text-[#FCD34D]" />
            {earnedFullPowerBadge ? 'CHIẾN TÍCH TỨ HOÀNG • 100% SỨC MẠNH' : 'ĐÃ THU PHỤC BOSS LUFFY'}
          </div>
          {gemsAwarded > 0 && (
            <div className="inline-flex items-center gap-1 rounded-full bg-[#A855F7]/25 px-2.5 py-1 text-xs font-black text-[#E9D5FF] ring-1 ring-[#A855F7]/50">
              <img src="/assets/icons/gem.png" alt="Gem" className="h-3.5 w-3.5 object-contain" />
              <span>+{gemsAwarded} Gems</span>
            </div>
          )}
        </div>

        <h2 className="mt-2.5 text-xl font-black text-white">
          Mở Khóa Vĩnh Viễn Giọng Gia Sư Luffy!
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[#D4D2CE]">{messageVi}</p>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            data-testid="equip-luffy-voice-now-btn"
            onClick={onEquipLuffyVoiceNow}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F59E0B] px-4 py-2.5 text-xs font-black text-[#14110E] shadow-lg transition hover:brightness-110"
          >
            <Volume2 className="h-4 w-4" />
            Bật Giọng Gia Sư Luffy Ngay
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#3E3A35] bg-[#24211E] px-4 py-2.5 text-xs font-bold text-[#CFCBC4] transition hover:text-white"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
