import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { GameIcon } from '@/components/GameIcon';

export interface AdventureMapNode {
  id: string;
  index: number; // 1..64 (displayed on the wooden tile)
  globalIndex?: number; // 0-based index
  stageId?: string;
  stageOrder?: number;
  stageIndex?: number;
  localLessonIndex?: number;
  stageTitleVi?: string;
  titleVi: string;
  kind: 'lesson' | 'boss';
  bossElo?: number;
  completed: boolean;
  unlocked: boolean;
  sequenceLocked?: boolean;
  proLocked?: boolean;
  prerequisiteIndex?: number;
}

/** Legacy node shape preserved for 100% backward compatibility */
export interface MapNodeItem {
  id: string;
  order: number;
  label: string;
  isBoss?: boolean;
  bossElo?: number;
  completed: boolean;
  locked: boolean;
}

export interface IsometricAdventureMapNewProps {
  nodes: AdventureMapNode[];
  currentNodeIndex: number; // 0-based target index
  activeIndex?: never;
  displayPawnIndex?: number; // optional override for delayed hop choreography
  hopFromIndex?: number | null; // when set and != targetIndex, plays 720ms parabolic Pawn hop!
  justCompletedIndex?: number | null; // highlights that tile flipping into green ✓ with golden sparkle burst
  onSelectNode: (node: AdventureMapNode) => void;
  onHopSound?: () => void; // invoked when the Pawn leaps/lands
}

export interface IsometricAdventureMapLegacyProps {
  nodes: MapNodeItem[];
  activeIndex: number;
  currentNodeIndex?: never;
  displayPawnIndex?: number;
  hopFromIndex?: number | null;
  justCompletedIndex?: number | null;
  onSelectNode: (index: number) => void;
  onHopSound?: () => void;
}

export type IsometricAdventureMapProps =
  | IsometricAdventureMapNewProps
  | IsometricAdventureMapLegacyProps;

interface Point {
  x: number;
  y: number;
}

const CANVAS_WIDTH = 360;
const STEP_DX = 35;
const STEP_DY = 27;
const X_MAX = 248;
const X_MIN = 108; // X_MAX - 4 * STEP_DX
const STEPS_PER_LEG = 4;
const HOP_DURATION_MS = 720;
const TRAIL_DOT_COUNT = 7;

const SPARKLE_ANGLES = [0, 60, 120, 180, 240, 300];

function isNewProps(props: IsometricAdventureMapProps): props is IsometricAdventureMapNewProps {
  return 'currentNodeIndex' in props && props.currentNodeIndex !== undefined;
}

function normalizeNode(raw: AdventureMapNode | MapNodeItem, idx: number): AdventureMapNode {
  if ('titleVi' in raw && 'kind' in raw) {
    return {
      ...raw,
      globalIndex: raw.globalIndex ?? idx,
    };
  }
  return {
    id: raw.id,
    index: raw.order,
    globalIndex: idx,
    titleVi: raw.label,
    kind: raw.isBoss ? 'boss' : 'lesson',
    bossElo: raw.bossElo,
    completed: raw.completed,
    unlocked: !raw.locked,
  };
}

function computeRoadLayout(count: number): { coords: Point[]; canvasHeight: number; y0: number } {
  const safeCount = Math.max(1, count);
  const bottomPad = 94;
  const topPad = safeCount > 8 ? 148 : 210;
  const roadSpan = Math.max(0, safeCount - 1) * STEP_DY;
  const canvasHeight = Math.max(540, roadSpan + bottomPad + topPad);
  const y0 = canvasHeight - bottomPad;

  const coords: Point[] = [];
  for (let i = 0; i < safeCount; i++) {
    const leg = Math.floor(i / STEPS_PER_LEG);
    const step = i % STEPS_PER_LEG;
    const x = leg % 2 === 0 ? X_MAX - step * STEP_DX : X_MIN + step * STEP_DX;
    const y = y0 - i * STEP_DY;
    coords.push({ x, y });
  }

  return { coords, canvasHeight, y0 };
}

function getStageShortLabel(node: AdventureMapNode): string {
  if (node.stageOrder !== undefined) {
    return `Chặng ${node.stageOrder}`;
  }
  if (node.stageTitleVi) {
    const match = node.stageTitleVi.match(/Chặng\s*\d+/i);
    if (match) return match[0];
    return node.stageTitleVi.slice(0, 12);
  }
  return 'Chặng';
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/** Smooth rounded isometric tile paths centered at (0,0) */
const TOP_DIAMOND_PATH =
  'M 0 -14.5 Q 2.6 -14.5 5.2 -12.9 L 21.6 -2.6 Q 24.4 -0.9 24.4 0.4 Q 24.4 1.8 21.6 3.5 L 5.2 13.7 Q 2.6 15.3 0 15.3 Q -2.6 15.3 -5.2 13.7 L -21.6 3.5 Q -24.4 1.8 -24.4 0.4 Q -24.4 -0.9 -21.6 -2.6 L -5.2 -12.9 Q -2.6 -14.5 0 -14.5 Z';

const LEFT_SIDE_PATH =
  'M -24.4 0.4 Q -24.4 1.8 -21.6 3.5 L -5.2 13.7 Q -2.6 15.3 0 15.3 L 0 24.1 Q -2.6 24.1 -5.2 22.5 L -21.6 12.3 Q -24.4 10.6 -24.4 9.2 Z';

const RIGHT_SIDE_PATH =
  'M 24.4 0.4 Q 24.4 1.8 21.6 3.5 L 5.2 13.7 Q 2.6 15.3 0 15.3 L 0 24.1 Q 2.6 24.1 5.2 22.5 L 21.6 12.3 Q 24.4 10.6 24.4 9.2 Z';

export const IsometricAdventureMap: React.FC<IsometricAdventureMapProps> = (props) => {
  const {
    displayPawnIndex,
    hopFromIndex = null,
    justCompletedIndex = null,
    onHopSound,
  } = props;

  const isNewApi = isNewProps(props);

  const normalizedNodes = useMemo(
    () => props.nodes.map((n, idx) => normalizeNode(n, idx)),
    [props.nodes],
  );

  const rawCurrentIdx = isNewApi ? props.currentNodeIndex : props.activeIndex;
  const maxIdx = Math.max(0, normalizedNodes.length - 1);
  const currentIdx = Math.max(0, Math.min(maxIdx, rawCurrentIdx));
  const targetPawnIdx = Math.max(
    0,
    Math.min(maxIdx, displayPawnIndex !== undefined ? displayPawnIndex : currentIdx),
  );

  const { coords, canvasHeight, y0 } = useMemo(
    () => computeRoadLayout(normalizedNodes.length),
    [normalizedNodes.length],
  );

  const activeCoord = coords[targetPawnIdx] ?? { x: 180, y: canvasHeight - 100 };

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const hasInitialScrolledRef = useRef(false);

  // Refs for 60fps requestAnimationFrame parabolic Pawn hop
  const pawnPosGroupRef = useRef<SVGGElement | null>(null);
  const pawnScaleGroupRef = useRef<SVGGElement | null>(null);
  const pawnShadowRef = useRef<SVGEllipseElement | null>(null);
  const trailDotsRef = useRef<Array<SVGCircleElement | null>>([]);
  const prevTargetIdxRef = useRef<number | null>(null);
  const lastHopSignatureRef = useRef<string | null>(null);
  const onHopSoundRef = useRef(onHopSound);
  onHopSoundRef.current = onHopSound;

  const [isHopping, setIsHopping] = useState(false);
  const [shockwaveAt, setShockwaveAt] = useState<{ x: number; y: number; key: number } | null>(
    null,
  );
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Smoothly keep the active Pawn framed ~62% down the viewport
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const targetScrollTop = Math.max(0, activeCoord.y - container.clientHeight * 0.62);
    if (typeof container.scrollTo === 'function') {
      container.scrollTo({
        top: targetScrollTop,
        behavior: hasInitialScrolledRef.current ? 'smooth' : 'auto',
      });
    } else {
      container.scrollTop = targetScrollTop;
    }
    hasInitialScrolledRef.current = true;
  }, [activeCoord.y, canvasHeight]);

  // Exact Candy-Crush 720ms parabolic Pawn hop choreography via requestAnimationFrame
  useLayoutEffect(() => {
    const prevIdx = prevTargetIdxRef.current;
    prevTargetIdxRef.current = targetPawnIdx;

    let effectiveFrom: number | null = null;
    if (
      hopFromIndex !== null &&
      hopFromIndex !== undefined &&
      hopFromIndex !== targetPawnIdx &&
      hopFromIndex >= 0 &&
      hopFromIndex < coords.length
    ) {
      effectiveFrom = hopFromIndex;
    } else if (
      prevIdx !== null &&
      targetPawnIdx === prevIdx + 1 &&
      prevIdx >= 0 &&
      prevIdx < coords.length
    ) {
      effectiveFrom = prevIdx;
    }

    const toCoord = coords[targetPawnIdx];
    if (!toCoord) return;

    // Keep resting transform synced when not hopping
    if (effectiveFrom === null) {
      lastHopSignatureRef.current = null;
      if (pawnPosGroupRef.current) {
        pawnPosGroupRef.current.setAttribute('transform', `translate(${toCoord.x}, ${toCoord.y})`);
      }
      if (pawnScaleGroupRef.current) {
        pawnScaleGroupRef.current.setAttribute('transform', 'scale(1, 1)');
      }
      if (pawnShadowRef.current) {
        pawnShadowRef.current.setAttribute('cx', String(toCoord.x));
        pawnShadowRef.current.setAttribute('cy', String(toCoord.y + 3));
        pawnShadowRef.current.setAttribute('rx', '13');
        pawnShadowRef.current.setAttribute('ry', '6.5');
        pawnShadowRef.current.setAttribute('opacity', '0.5');
      }
      return;
    }

    const signature = `${effectiveFrom}->${targetPawnIdx}`;
    if (lastHopSignatureRef.current === signature) {
      return;
    }
    lastHopSignatureRef.current = signature;

    const fromCoord = coords[effectiveFrom];
    if (!fromCoord) return;

    setIsHopping(true);
    let rafId = 0;
    let soundFired = false;
    let landingTriggered = false;
    let startTime: number | null = null;

    const setHiddenTrails = () => {
      for (let i = 0; i < TRAIL_DOT_COUNT; i++) {
        const dot = trailDotsRef.current[i];
        if (dot) dot.setAttribute('opacity', '0');
      }
    };

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const elapsed = now - startTime;
      const p = Math.min(1, elapsed / HOP_DURATION_MS);

      let gx = toCoord.x;
      let gy = toCoord.y;
      let arcLift = 0;
      let scaleX = 1;
      let scaleY = 1;
      let shadowScale = 1;
      let shadowOpacity = 0.5;

      if (p < 0.16) {
        // Phase 1: Anticipation squash on start tile
        const u = p / 0.16;
        const squash = Math.sin(u * Math.PI * 0.5);
        gx = fromCoord.x;
        gy = fromCoord.y;
        arcLift = 0;
        scaleX = 1 + 0.2 * squash; // -> 1.20
        scaleY = 1 - 0.22 * squash; // -> 0.78
        shadowScale = 1 + 0.14 * squash;
        shadowOpacity = 0.56;
        setHiddenTrails();
      } else if (p < 0.84) {
        // Phase 2: High parabolic arc + 7 glowing golden stardust trail dots
        if (!soundFired) {
          soundFired = true;
          onHopSoundRef.current?.();
        }
        const u = (p - 0.16) / (0.84 - 0.16);
        const eu = 0.35 * u + 0.65 * easeInOutQuad(u);
        gx = fromCoord.x + (toCoord.x - fromCoord.x) * eu;
        gy = fromCoord.y + (toCoord.y - fromCoord.y) * eu;
        arcLift = Math.sin(u * Math.PI) * 48;

        // Dynamic stretch at takeoff & descent, rounded at apex
        const apexFactor = Math.sin(u * Math.PI);
        const stretchPulse = Math.sin(u * Math.PI * 2);
        scaleX = 0.92 + 0.1 * apexFactor - 0.04 * Math.abs(stretchPulse);
        scaleY = 1.16 - 0.12 * apexFactor + 0.05 * Math.abs(stretchPulse);

        shadowScale = 1 - 0.44 * (arcLift / 48);
        shadowOpacity = 0.52 - 0.28 * (arcLift / 48);

        for (let i = 0; i < TRAIL_DOT_COUNT; i++) {
          const dot = trailDotsRef.current[i];
          if (!dot) continue;
          const tu = u - (i + 1) * 0.068;
          if (tu > 0.01 && tu < 0.99) {
            const teu = 0.35 * tu + 0.65 * easeInOutQuad(tu);
            const tx = fromCoord.x + (toCoord.x - fromCoord.x) * teu;
            const ty =
              fromCoord.y + (toCoord.y - fromCoord.y) * teu - Math.sin(tu * Math.PI) * 48 - 10;
            const fade = Math.max(0, (1 - i / TRAIL_DOT_COUNT) * Math.min(1, tu * 5) * 0.92);
            const r = Math.max(1.3, 3.8 - i * 0.38);
            dot.setAttribute('cx', tx.toFixed(1));
            dot.setAttribute('cy', ty.toFixed(1));
            dot.setAttribute('r', r.toFixed(2));
            dot.setAttribute('opacity', fade.toFixed(2));
          } else {
            dot.setAttribute('opacity', '0');
          }
        }
      } else {
        // Phase 3: Elastic landing bounce + shockwave ring
        if (!landingTriggered) {
          landingTriggered = true;
          setShockwaveAt({ x: toCoord.x, y: toCoord.y, key: Date.now() });
        }
        const u = (p - 0.84) / 0.16;
        gx = toCoord.x;
        gy = toCoord.y;
        arcLift = 0;
        const damp = 1 - u;
        const osc = Math.cos(u * Math.PI * 1.5);
        scaleX = 1 + 0.18 * osc * damp;
        scaleY = 1 - 0.16 * osc * damp;
        shadowScale = 1 + 0.15 * osc * damp;
        shadowOpacity = 0.52;

        // Fade out remaining trail dots smoothly
        for (let i = 0; i < TRAIL_DOT_COUNT; i++) {
          const dot = trailDotsRef.current[i];
          if (!dot) continue;
          const curOpacity = Number(dot.getAttribute('opacity') || '0');
          dot.setAttribute('opacity', (curOpacity * (1 - u)).toFixed(2));
        }
      }

      if (pawnPosGroupRef.current) {
        pawnPosGroupRef.current.setAttribute(
          'transform',
          `translate(${gx.toFixed(2)}, ${(gy - arcLift).toFixed(2)})`,
        );
      }
      if (pawnScaleGroupRef.current) {
        pawnScaleGroupRef.current.setAttribute(
          'transform',
          `scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`,
        );
      }
      if (pawnShadowRef.current) {
        pawnShadowRef.current.setAttribute('cx', gx.toFixed(2));
        pawnShadowRef.current.setAttribute('cy', (gy + 3).toFixed(2));
        pawnShadowRef.current.setAttribute('rx', (13 * shadowScale).toFixed(2));
        pawnShadowRef.current.setAttribute('ry', (6.5 * shadowScale).toFixed(2));
        pawnShadowRef.current.setAttribute('opacity', shadowOpacity.toFixed(2));
      }

      if (p < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setHiddenTrails();
        setIsHopping(false);
        if (pawnPosGroupRef.current) {
          pawnPosGroupRef.current.setAttribute('transform', `translate(${toCoord.x}, ${toCoord.y})`);
        }
        if (pawnScaleGroupRef.current) {
          pawnScaleGroupRef.current.setAttribute('transform', 'scale(1, 1)');
        }
        if (pawnShadowRef.current) {
          pawnShadowRef.current.setAttribute('cx', String(toCoord.x));
          pawnShadowRef.current.setAttribute('cy', String(toCoord.y + 3));
          pawnShadowRef.current.setAttribute('rx', '13');
          pawnShadowRef.current.setAttribute('ry', '6.5');
          pawnShadowRef.current.setAttribute('opacity', '0.5');
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [coords, hopFromIndex, targetPawnIdx]);

  // Clear shockwave ring after its CSS animation completes
  useEffect(() => {
    if (!shockwaveAt) return;
    const timer = window.setTimeout(() => setShockwaveAt(null), 700);
    return () => window.clearTimeout(timer);
  }, [shockwaveAt]);

  // Continuous path ribbon connecting every tile
  const roadPathD = useMemo(() => {
    if (coords.length <= 1) return '';
    return coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y + 6}`).join(' ');
  }, [coords]);

  // Compute stage start indices for tasteful wooden milestone flags
  const stageMilestones = useMemo(() => {
    const result: Array<{ idx: number; label: string; side: 'left' | 'right' }> = [];
    let lastStageKey: string | undefined = undefined;
    normalizedNodes.forEach((node, idx) => {
      const key =
        node.stageId ?? (node.stageOrder !== undefined ? `stage-${node.stageOrder}` : undefined);
      if (key && key !== lastStageKey) {
        lastStageKey = key;
        const pos = coords[idx];
        if (!pos) return;
        // Tuck milestone flag on the open side away from bends/scenery
        const side: 'left' | 'right' = pos.x >= 180 ? 'right' : 'left';
        result.push({ idx, label: getStageShortLabel(node), side });
      }
    });
    return result;
  }, [coords, normalizedNodes]);

  // Small meadow grass tufts and wildflowers placed outside the tile path
  const meadowAccents = useMemo(() => {
    const items: Array<{ x: number; y: number; kind: 'flower' | 'tuft' }> = [];
    const rows = Math.floor(canvasHeight / 58);
    for (let r = 0; r < rows; r++) {
      const y = canvasHeight - 36 - r * 56;
      const candidates = [
        { x: 24 + ((r * 37) % 42), y: y - ((r * 13) % 18) },
        { x: 300 + ((r * 29) % 42), y: y + ((r * 11) % 16) },
      ];
      for (const c of candidates) {
        const nearRoad = coords.some(
          (pt) => Math.abs(pt.x - c.x) < 42 && Math.abs(pt.y - c.y) < 30,
        );
        if (!nearRoad) {
          items.push({
            x: c.x,
            y: c.y,
            kind: (r + c.x) % 3 === 0 ? 'flower' : 'tuft',
          });
        }
      }
    }
    return items;
  }, [canvasHeight, coords]);

  const handleTileClick = (node: AdventureMapNode, idx: number) => {
    if (isNewApi) {
      props.onSelectNode(node);
    } else {
      props.onSelectNode(idx);
    }
  };

  // Render tiles in back-to-front painter's order (topmost y first -> bottommost y last)
  // so lower tiles naturally overlap shadows cleanly in isometric depth!
  const sortedTileIndices = useMemo(
    () =>
      normalizedNodes
        .map((_, idx) => idx)
        .sort((a, b) => (coords[a]?.y ?? 0) - (coords[b]?.y ?? 0)),
    [coords, normalizedNodes],
  );

  // Scenery vertical anchors computed from y0 so both 5-node and 30-node maps frame beautifully
  const cabinAnchor = { x: 288, y: y0 - 108 };
  const benchTreeAnchor = { x: 66, y: y0 - 216 };
  const pondAnchor = { x: 288, y: y0 - 324 };
  const towerAnchor = { x: 64, y: y0 - 432 };
  const knightAnchor = { x: 290, y: y0 - 540 };
  const pineLanternAnchor = { x: 64, y: y0 - 648 };
  const summitBannerAnchor = { x: 292, y: y0 - 756 };
  const lastCoord = coords[coords.length - 1] ?? { x: 143, y: 120 };
  const showHigherScenery = normalizedNodes.length >= 16;
  const showSummitArch = normalizedNodes.length >= 25;

  // Dynamic repeating upper-bend scenic landmarks for long 40..64+ tile roads
  const upperSceneryItems = useMemo(() => {
    const items: Array<{ x: number; y: number; kind: 'pine' | 'tower' | 'knight' | 'pond' }> = [];
    const kinds: Array<'pine' | 'tower' | 'knight' | 'pond'> = ['pine', 'knight', 'tower', 'pond'];
    let k = 0;
    for (let dy = 864; dy < canvasHeight - 230; dy += 116) {
      const y = y0 - dy;
      if (y < lastCoord.y + 72) break;
      const onRight = k % 2 === 0;
      items.push({
        x: onRight ? 290 : 64,
        y,
        kind: kinds[k % kinds.length],
      });
      k += 1;
    }
    return items;
  }, [canvasHeight, y0, lastCoord.y]);

  const hoveredNode = hoveredIdx !== null ? normalizedNodes[hoveredIdx] : null;
  const hoveredCoord = hoveredIdx !== null ? coords[hoveredIdx] : null;

  return (
    <div
      ref={scrollRef}
      className="iso-map-scroll relative flex-1 overflow-y-auto overflow-x-hidden select-none bg-[#29562A]"
    >
      <style>{`
        .iso-map-scroll::-webkit-scrollbar {
          width: 6px;
        }
        .iso-map-scroll::-webkit-scrollbar-track {
          background: #1D3E1E;
        }
        .iso-map-scroll::-webkit-scrollbar-thumb {
          background: #3F7341;
          border-radius: 9999px;
        }
        .iso-map-scroll::-webkit-scrollbar-thumb:hover {
          background: #539056;
        }
        @keyframes isoPawnIdle {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-4.5px); }
        }
        @keyframes isoAuraPulse {
          0%, 100% { transform: scale(0.92); opacity: 0.55; }
          50% { transform: scale(1.16); opacity: 0.9; }
        }
        @keyframes isoSmokePuff {
          0% { transform: translate(0px, 0px) scale(0.55); opacity: 0; }
          20% { opacity: 0.72; }
          100% { transform: translate(11px, -30px) scale(1.45); opacity: 0; }
        }
        @keyframes isoShockwave {
          0% { transform: scale(0.45); opacity: 0.95; }
          100% { transform: scale(1.85); opacity: 0; }
        }
        @keyframes isoTileHalo {
          0% { transform: scale(0.5); opacity: 1; }
          70% { opacity: 0.75; }
          100% { transform: scale(2.0); opacity: 0; }
        }
        @keyframes isoSparklePop {
          0% { transform: translate(0px, 0px) scale(0.3) rotate(0deg); opacity: 1; }
          70% { opacity: 1; }
          100% { transform: translate(var(--sx), var(--sy)) scale(1.15) rotate(65deg); opacity: 0; }
        }
        @keyframes isoWaterShimmer {
          0%, 100% { opacity: 0.35; }
          50% { opacity: 0.85; }
        }
        @keyframes isoFlagFlutter {
          0%, 100% { transform: skewY(0deg); }
          50% { transform: skewY(-5deg); }
        }
        .iso-pawn-idle {
          animation: isoPawnIdle 2.2s ease-in-out infinite;
        }
        .iso-aura-pulse {
          animation: isoAuraPulse 2.2s ease-in-out infinite;
          transform-box: fill-box;
          transform-origin: center;
        }
        .iso-smoke-1 {
          animation: isoSmokePuff 3.2s ease-out infinite;
        }
        .iso-smoke-2 {
          animation: isoSmokePuff 3.2s ease-out 1.05s infinite;
        }
        .iso-smoke-3 {
          animation: isoSmokePuff 3.2s ease-out 2.1s infinite;
        }
        .iso-shockwave {
          animation: isoShockwave 0.65s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          transform-box: fill-box;
          transform-origin: center;
        }
        .iso-tile-halo {
          animation: isoTileHalo 0.95s ease-out infinite;
          transform-box: fill-box;
          transform-origin: center;
        }
        .iso-sparkle-star {
          animation: isoSparklePop 0.95s cubic-bezier(0.2, 0.85, 0.35, 1) infinite;
        }
        .iso-water-shimmer {
          animation: isoWaterShimmer 2.8s ease-in-out infinite;
        }
        .iso-flag-wave {
          animation: isoFlagFlutter 2.4s ease-in-out infinite;
          transform-box: fill-box;
          transform-origin: left center;
        }
        .iso-tile-btn {
          cursor: pointer;
          transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1), filter 150ms ease;
        }
        .iso-tile-btn:hover {
          transform: translateY(-2.5px);
          filter: brightness(1.08);
        }
      `}</style>

      <div
        className="relative mx-auto"
        style={{ width: `${CANVAS_WIDTH}px`, height: `${canvasHeight}px` }}
      >
        <svg
          viewBox={`0 0 ${CANVAS_WIDTH} ${canvasHeight}`}
          width={CANVAS_WIDTH}
          height={canvasHeight}
          className="block h-full w-full"
        >
          <defs>
            {/* Alternating isometric grass diamond tiling matching Chess.com Puzzles */}
            <pattern
              id="isoMap-grassPattern"
              width="70"
              height="54"
              patternUnits="userSpaceOnUse"
            >
              <rect width="70" height="54" fill="#2D5F2F" />
              <polygon points="35,0 70,27 35,54 0,27" fill="#336B35" />
              <polygon points="0,0 35,0 0,27" fill="#29562A" />
              <polygon points="70,0 35,0 70,27" fill="#29562A" />
              <polygon points="0,54 35,54 0,27" fill="#29562A" />
              <polygon points="70,54 35,54 70,27" fill="#29562A" />
            </pattern>

            {/* Wooden tile warm golden-cream top gradient */}
            <linearGradient id="isoMap-woodTop" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F8DFA8" />
              <stop offset="55%" stopColor="#EFCC87" />
              <stop offset="100%" stopColor="#E1B364" />
            </linearGradient>

            {/* Locked tile muted wood gradient */}
            <linearGradient id="isoMap-lockedTop" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#C8BCA5" />
              <stop offset="100%" stopColor="#9C907A" />
            </linearGradient>

            {/* Completed emerald tile gradient */}
            <linearGradient id="isoMap-doneTop" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#94D357" />
              <stop offset="55%" stopColor="#77B63F" />
              <stop offset="100%" stopColor="#5D9A2B" />
            </linearGradient>

            {/* Boss dark obsidian pedestal gradient */}
            <linearGradient id="isoMap-bossTop" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#3D3630" />
              <stop offset="60%" stopColor="#2A2521" />
              <stop offset="100%" stopColor="#1B1714" />
            </linearGradient>

            {/* Boss completed emerald-obsidian gradient */}
            <linearGradient id="isoMap-bossDoneTop" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#467C2B" />
              <stop offset="100%" stopColor="#264717" />
            </linearGradient>

            {/* Gold rim gradient */}
            <linearGradient id="isoMap-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="50%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>

            {/* Turquoise lily pond gradient */}
            <linearGradient id="isoMap-pondWater" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#43D3FA" />
              <stop offset="55%" stopColor="#1FAFE8" />
              <stop offset="100%" stopColor="#1284BF" />
            </linearGradient>

            {/* Glossy 3D Emerald Green Pawn radial gradient */}
            <radialGradient id="isoMap-pawnBody" cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#B4F676" />
              <stop offset="40%" stopColor="#69C43D" />
              <stop offset="85%" stopColor="#3E8C24" />
              <stop offset="100%" stopColor="#275F15" />
            </radialGradient>

            <radialGradient id="isoMap-pawnHead" cx="34%" cy="30%" r="68%">
              <stop offset="0%" stopColor="#C9FA97" />
              <stop offset="45%" stopColor="#72CC44" />
              <stop offset="100%" stopColor="#327A1B" />
            </radialGradient>

            {/* Golden Knight Monument gradient */}
            <linearGradient id="isoMap-goldStatue" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="48%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#92400E" />
            </linearGradient>

            {/* Subtle warm cabin window glow */}
            <radialGradient id="isoMap-windowGlow" cx="50%" cy="50%" r="60%">
              <stop offset="0%" stopColor="#FFF5B8" />
              <stop offset="100%" stopColor="#F59E0B" />
            </radialGradient>

            {/* Subtle warm lantern glow */}
            <radialGradient id="isoMap-lanternAura" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </radialGradient>

            {/* Soft drop shadow for speech badge */}
            <filter id="isoMap-softShadow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#0A1A0B" floodOpacity="0.45" />
            </filter>
          </defs>

          {/* LAYER 1: Lush Isometric Grass Diamond Background */}
          <rect width={CANVAS_WIDTH} height={canvasHeight} fill="url(#isoMap-grassPattern)" />

          {/* Subtle meadow grass tufts & wildflowers */}
          <g className="pointer-events-none">
            {meadowAccents.map((item, i) =>
              item.kind === 'flower' ? (
                <g key={`accent-${i}`} transform={`translate(${item.x}, ${item.y})`}>
                  <circle cx="-2.2" cy="0" r="1.5" fill="#FFFDF5" opacity="0.9" />
                  <circle cx="2.2" cy="0" r="1.5" fill="#FFFDF5" opacity="0.9" />
                  <circle cx="0" cy="-2" r="1.5" fill="#FFFDF5" opacity="0.9" />
                  <circle cx="0" cy="2" r="1.5" fill="#FFFDF5" opacity="0.9" />
                  <circle cx="0" cy="0" r="1.2" fill="#FACC15" />
                </g>
              ) : (
                <g key={`accent-${i}`} transform={`translate(${item.x}, ${item.y})`} opacity="0.55">
                  <path
                    d="M-3 3 L-5 -2 M0 3 L0 -3.5 M3 3 L5 -1.5"
                    stroke="#4C8F43"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                </g>
              ),
            )}
          </g>

          {/* LAYER 2: Continuous Meadow Dirt Path & Shadow Ribbon under the S-Curve Road */}
          {roadPathD && (
            <g className="pointer-events-none">
              <path
                d={roadPathD}
                fill="none"
                stroke="#1E4220"
                strokeWidth="36"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.62"
              />
              <path
                d={roadPathD}
                fill="none"
                stroke="#3C4E2C"
                strokeWidth="22"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.45"
              />
            </g>
          )}

          {/* LAYER 3: Rich Multi-Layered Isometric Scenery in Open Bend Pockets */}
          <g className="pointer-events-none">
            {/* 1. LOWER-RIGHT BEND: Cozy Log Cabin with Shingled Roof & Chimney Smoke */}
            <g transform={`translate(${cabinAnchor.x}, ${cabinAnchor.y})`}>
              {/* Soft ground shadow & tiny garden tufts */}
              <ellipse cx="0" cy="24" rx="44" ry="20" fill="rgba(12, 28, 13, 0.36)" />
              {/* Tiny white wildflowers by doorstep */}
              <circle cx="-35" cy="18" r="1.8" fill="#FFFDF5" />
              <circle cx="-32" cy="20" r="1.4" fill="#FACC15" />
              <circle cx="-39" cy="11" r="1.5" fill="#FFFDF5" />
              {/* Cabin left wall (front with door) */}
              <polygon
                points="-34,6 -2,23 -2,-6 -34,-23"
                fill="#A76B37"
                stroke="#4F2D13"
                strokeWidth="1.3"
              />
              {/* Horizontal log plank lines on left wall */}
              <line x1="-34" y1="-15" x2="-2" y2="2" stroke="#6E411C" strokeWidth="1" opacity="0.6" />
              <line x1="-34" y1="-8" x2="-2" y2="9" stroke="#6E411C" strokeWidth="1" opacity="0.6" />
              <line x1="-34" y1="-1" x2="-2" y2="16" stroke="#6E411C" strokeWidth="1" opacity="0.6" />
              {/* Cabin gable triangle */}
              <polygon
                points="-34,-23 -2,-6 -18,-33"
                fill="#B87941"
                stroke="#4F2D13"
                strokeWidth="1.2"
              />
              {/* Cabin right wall */}
              <polygon
                points="-2,23 34,4 34,-25 -2,-6"
                fill="#804E24"
                stroke="#4F2D13"
                strokeWidth="1.3"
              />
              {/* Log lines on right wall */}
              <line x1="-2" y1="2" x2="34" y2="-17" stroke="#533014" strokeWidth="1" opacity="0.6" />
              <line x1="-2" y1="9" x2="34" y2="-10" stroke="#533014" strokeWidth="1" opacity="0.6" />
              <line x1="-2" y1="16" x2="34" y2="-3" stroke="#533014" strokeWidth="1" opacity="0.6" />
              {/* Plank door on left wall */}
              <polygon
                points="-23,12 -11,18 -11,-1 -23,-7"
                fill="#5A3416"
                stroke="#3A1F0C"
                strokeWidth="1.2"
              />
              <circle cx="-13.5" cy="9" r="1.2" fill="#F5C563" />
              {/* Warm lit window on right wall */}
              <polygon
                points="10,7 22,1 22,-10 10,-4"
                fill="url(#isoMap-windowGlow)"
                stroke="#4A2910"
                strokeWidth="1.4"
              />
              <line x1="16" y1="4" x2="16" y2="-7" stroke="#4A2910" strokeWidth="1" />
              <line x1="10" y1="1.5" x2="22" y2="-4.5" stroke="#4A2910" strokeWidth="1" />
              {/* Shingled Roof */}
              <polygon
                points="-40,-21 -18,-40 20,-58 41,-25 -2,-2"
                fill="#6C3F1E"
                stroke="#3D210D"
                strokeWidth="1.4"
              />
              {/* Bright roof pitch highlight */}
              <polygon
                points="-18,-40 20,-58 41,-25 -2,-2"
                fill="#7D4A24"
                stroke="#3D210D"
                strokeWidth="1.2"
              />
              {/* Shingle rows */}
              <line x1="-8" y1="-34" x2="28" y2="-51" stroke="#4F2B11" strokeWidth="1" opacity="0.55" />
              <line x1="-5" y1="-24" x2="32" y2="-42" stroke="#4F2B11" strokeWidth="1" opacity="0.55" />
              <line x1="-3" y1="-14" x2="36" y2="-33" stroke="#4F2B11" strokeWidth="1" opacity="0.55" />
              {/* Roof ridge trim */}
              <line x1="-18" y1="-40" x2="20" y2="-58" stroke="#A66D3B" strokeWidth="2.2" strokeLinecap="round" />
              {/* Stone Chimney */}
              <polygon
                points="14,-48 24,-53 24,-34 14,-29"
                fill="#A4A29E"
                stroke="#484643"
                strokeWidth="1.1"
              />
              <polygon
                points="6,-52 14,-48 14,-29 6,-33"
                fill="#D6D3CE"
                stroke="#484643"
                strokeWidth="1.1"
              />
              <polygon
                points="6,-52 16,-57 24,-53 14,-48"
                fill="#E7E5E0"
                stroke="#484643"
                strokeWidth="1"
              />
              {/* 3 Animated Floating Smoke Puffs */}
              <g transform="translate(15, -56)">
                <circle className="iso-smoke-1" cx="0" cy="0" r="3.4" fill="#F5F5F4" />
                <circle className="iso-smoke-2" cx="2" cy="-2" r="4" fill="#E7E5E4" />
                <circle className="iso-smoke-3" cx="-1" cy="-1" r="3.2" fill="#FAFAF9" />
              </g>
              {/* Tiny shrub beside cabin */}
              <circle cx="29" cy="14" r="7" fill="#468A32" />
              <circle cx="35" cy="17" r="5.5" fill="#5CA641" />
              <circle cx="24" cy="18" r="5" fill="#3C762A" />
            </g>

            {/* 2. MID-LEFT BEND: Shaded Oak Tree + Slatted Wooden Bench + Mini Chessboard + White 3D Rook Trophy */}
            <g transform={`translate(${benchTreeAnchor.x}, ${benchTreeAnchor.y})`}>
              {/* Oak Tree (behind bench) */}
              <g transform="translate(-14, -18)">
                <ellipse cx="0" cy="24" rx="22" ry="10" fill="rgba(12, 28, 13, 0.32)" />
                {/* Trunk */}
                <path
                  d="M-5 24 L-4 -8 L4 -8 L5 24 Q0 27 -5 24 Z"
                  fill="#754A26"
                  stroke="#492B12"
                  strokeWidth="1.2"
                />
                <path d="M-1 22 L-1 -5" stroke="#966236" strokeWidth="1.5" opacity="0.6" />
                {/* Layered Oak Canopies */}
                <circle cx="-12" cy="-14" r="14" fill="#498A31" />
                <circle cx="12" cy="-14" r="13" fill="#3F7A29" />
                <circle cx="0" cy="-26" r="16" fill="#5EA63E" />
                <circle cx="-8" cy="-24" r="11" fill="#6BB647" />
                <circle cx="9" cy="-22" r="10" fill="#519435" />
                <circle cx="-4" cy="-31" r="7.5" fill="#7CC654" opacity="0.7" />
              </g>

              {/* Small green bush beside bench */}
              <g transform="translate(26, 2)">
                <circle cx="0" cy="0" r="7.5" fill="#4B8E33" />
                <circle cx="6" cy="2" r="6" fill="#62AC44" />
                <circle cx="-5" cy="3" r="5.5" fill="#3E7A2A" />
              </g>

              {/* Slatted Wooden Park Bench */}
              <g transform="translate(8, 18)">
                <ellipse cx="0" cy="14" rx="34" ry="13" fill="rgba(12, 28, 13, 0.35)" />
                {/* Iron/wood legs */}
                <line x1="-22" y1="6" x2="-22" y2="18" stroke="#4D2E14" strokeWidth="2.4" />
                <line x1="-2" y1="16" x2="-2" y2="26" stroke="#4D2E14" strokeWidth="2.4" />
                <line x1="22" y1="-2" x2="22" y2="10" stroke="#4D2E14" strokeWidth="2.4" />
                <line x1="12" y1="-8" x2="12" y2="4" stroke="#4D2E14" strokeWidth="2.2" />
                {/* Backrest slats */}
                <polygon
                  points="-26,-4 12,-24 16,-19 -22,1"
                  fill="#B37942"
                  stroke="#5E3818"
                  strokeWidth="1.1"
                />
                <polygon
                  points="-26,-11 12,-31 16,-26 -22,-6"
                  fill="#C48950"
                  stroke="#5E3818"
                  strokeWidth="1.1"
                />
                {/* Bench Seat */}
                <polygon
                  points="-24,5 14,-15 28,-7 -10,13"
                  fill="#BD8248"
                  stroke="#5E3818"
                  strokeWidth="1.2"
                />
                <polygon
                  points="-10,13 28,-7 28,-3 -10,17"
                  fill="#875529"
                  stroke="#5E3818"
                  strokeWidth="1"
                />
                <line x1="-18" y1="8" x2="20" y2="-12" stroke="#75461E" strokeWidth="0.9" />

                {/* Miniature Green-and-Cream Chessboard on the Bench */}
                <g transform="translate(-8, 1)">
                  <polygon
                    points="0,0 13,-7 22,-2 9,5"
                    fill="#EEEED2"
                    stroke="#3C5E2D"
                    strokeWidth="1"
                  />
                  {/* Mini green squares */}
                  <polygon points="3.2,-1.7 6.5,-3.5 9,-2.2 5.7,-0.4" fill="#639A46" />
                  <polygon points="9.7,-5.2 13,-7 15.5,-5.7 12.2,-3.9" fill="#639A46" />
                  <polygon points="6.5,-0.5 9.8,-2.3 12.3,-1 9,0.8" fill="#639A46" />
                  <polygon points="13,-4 16.3,-5.8 18.8,-4.5 15.5,-2.7" fill="#639A46" />
                </g>

                {/* Shiny White 3D Rook Trophy seated on the right end of bench */}
                <g transform="translate(13, -15)">
                  <ellipse cx="0" cy="8" rx="6.5" ry="3.2" fill="rgba(0,0,0,0.28)" />
                  {/* Rook base */}
                  <ellipse cx="0" cy="6.5" rx="6" ry="2.8" fill="#E5E7EB" stroke="#9CA3AF" strokeWidth="0.9" />
                  {/* Rook column */}
                  <path
                    d="M-4.5 5.5 L-3.5 -6 L3.5 -6 L4.5 5.5 Z"
                    fill="#F9FAFB"
                    stroke="#9CA3AF"
                    strokeWidth="0.9"
                  />
                  {/* Specular highlight */}
                  <path d="M-2.2 4.5 L-1.6 -5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
                  {/* Rook crown/battlements */}
                  <path
                    d="M-5.2 -6 L-5.2 -11.5 L-2.8 -11.5 L-2.8 -9.3 L-1.1 -9.3 L-1.1 -11.5 L1.1 -11.5 L1.1 -9.3 L2.8 -9.3 L2.8 -11.5 L5.2 -11.5 L5.2 -6 Z"
                    fill="#FFFFFF"
                    stroke="#9CA3AF"
                    strokeWidth="0.9"
                  />
                  {/* Little festive gold crown sparkle on Rook */}
                  <circle cx="0" cy="-13" r="1.4" fill="#FACC15" />
                </g>
              </g>
            </g>

            {/* 3. UPPER-RIGHT BEND: Turquoise Lily Pond with Lily Pads, Pink Lotus, Pebbles & Cute Frog */}
            <g transform={`translate(${pondAnchor.x}, ${pondAnchor.y})`}>
              {/* Outer mossy bank */}
              <ellipse cx="0" cy="2" rx="48" ry="31" fill="#234B24" opacity="0.65" />
              <ellipse cx="0" cy="1" rx="45" ry="28.5" fill="#4E8440" />
              {/* Main turquoise pond basin */}
              <path
                d="M-40 2 C-42 -15, -18 -27, 6 -24 C29 -21, 44 -8, 41 6 C38 20, 14 27, -10 24 C-30 22, -38 14, -40 2 Z"
                fill="url(#isoMap-pondWater)"
                stroke="#8EE4FF"
                strokeWidth="1.8"
              />
              {/* Water shimmer ripples */}
              <path
                className="iso-water-shimmer"
                d="M-22 -4 Q-12 -8 -3 -4 M8 10 Q18 7 26 10 M-14 14 Q-6 12 2 14"
                fill="none"
                stroke="#CCF4FF"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              {/* Smooth white/grey lakeside pebbles */}
              <ellipse cx="26" cy="-14" rx="9" ry="5.5" fill="#E5E7EB" stroke="#9CA3AF" strokeWidth="1" />
              <ellipse cx="34" cy="-9" rx="5.5" ry="3.4" fill="#D1D5DB" stroke="#9CA3AF" strokeWidth="0.9" />
              <ellipse cx="29" cy="17" rx="7" ry="4.2" fill="#E5E7EB" stroke="#9CA3AF" strokeWidth="1" />
              <ellipse cx="-26" cy="17" rx="5" ry="3" fill="#CBD5E1" />

              {/* Green Lily Pad 1 (bottom-right) */}
              <g transform="translate(12, 5)">
                <path
                  d="M0 0 L12 -3 A13 8.5 0 1 1 8 -7 Z"
                  fill="#67B83C"
                  stroke="#3F7C21"
                  strokeWidth="1"
                />
                <line x1="0" y1="0" x2="-9" y2="2" stroke="#8AD65C" strokeWidth="0.8" />
                <line x1="0" y1="0" x2="-2" y2="-6" stroke="#8AD65C" strokeWidth="0.8" />
              </g>
              {/* Green Lily Pad 2 (mid-left) */}
              <g transform="translate(-14, 1)">
                <path
                  d="M0 0 L-9 -4 A10 6.5 0 1 0 -5 -6 Z"
                  fill="#59A832"
                  stroke="#3A721E"
                  strokeWidth="0.9"
                />
              </g>
              {/* Pink Blooming Lotus */}
              <g transform="translate(-12, -11)">
                <ellipse cx="0" cy="4" rx="7.5" ry="4.5" fill="#4D9A2B" />
                <ellipse cx="-3.5" cy="0" rx="3.2" ry="5" transform="rotate(-25 -3.5 0)" fill="#F472B6" />
                <ellipse cx="3.5" cy="0" rx="3.2" ry="5" transform="rotate(25 3.5 0)" fill="#F472B6" />
                <ellipse cx="0" cy="-1.5" rx="3" ry="5.2" fill="#F9A8D4" />
                <circle cx="0" cy="0.5" r="2.2" fill="#FDE047" />
              </g>
              {/* Cute Tiny Green Frog perched on top pebble */}
              <g transform="translate(24, -18)">
                <ellipse cx="0" cy="1.5" rx="5.2" ry="3.8" fill="#5CC43A" stroke="#2D6A1A" strokeWidth="0.9" />
                <circle cx="-2.4" cy="-2" r="1.9" fill="#7CE05A" stroke="#2D6A1A" strokeWidth="0.7" />
                <circle cx="2.4" cy="-2" r="1.9" fill="#7CE05A" stroke="#2D6A1A" strokeWidth="0.7" />
                <circle cx="-2.4" cy="-2.2" r="0.85" fill="#111827" />
                <circle cx="2.4" cy="-2.2" r="0.85" fill="#111827" />
                <path d="M-2.2 1.8 Q0 3.2 2.2 1.8" fill="none" stroke="#1E4612" strokeWidth="0.8" />
              </g>
              {/* Pond reeds */}
              <path
                d="M-36 -6 Q-40 -16 -38 -23 M-32 -8 Q-34 -18 -30 -24 M-3 22 Q-5 14 -2 10"
                fill="none"
                stroke="#489336"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </g>

            {/* 4. HIGHER BENDS (Rendered automatically for 16–30 tile maps!) */}
            {showHigherScenery && (
              <>
                {/* Pocket 4 (Left, Stage 3-4): Stone Watchtower / Castle Turret + Pine Grove */}
                <g transform={`translate(${towerAnchor.x}, ${towerAnchor.y})`}>
                  <ellipse cx="0" cy="24" rx="36" ry="16" fill="rgba(12, 28, 13, 0.35)" />
                  {/* Left Pine Tree */}
                  <g transform="translate(-26, 4)">
                    <rect x="-2.5" y="10" width="5" height="9" fill="#5D3A1A" />
                    <polygon points="0,-16 12,4 -12,4" fill="#3B7B2E" />
                    <polygon points="0,-6 14,13 -14,13" fill="#2F6624" />
                  </g>
                  {/* Stone Watchtower */}
                  <g transform="translate(6, 0)">
                    {/* Tower Base Left & Right */}
                    <polygon
                      points="-18,16 0,25 0,-18 -18,-27"
                      fill="#9CA3AF"
                      stroke="#4B5563"
                      strokeWidth="1.2"
                    />
                    <polygon
                      points="0,25 18,16 18,-27 0,-18"
                      fill="#6B7280"
                      stroke="#4B5563"
                      strokeWidth="1.2"
                    />
                    {/* Stone masonry lines */}
                    <line x1="-18" y1="2" x2="0" y2="11" stroke="#6B7280" strokeWidth="0.9" opacity="0.6" />
                    <line x1="-18" y1="-12" x2="0" y2="-3" stroke="#6B7280" strokeWidth="0.9" opacity="0.6" />
                    <line x1="0" y1="11" x2="18" y2="2" stroke="#4B5563" strokeWidth="0.9" opacity="0.6" />
                    {/* Arrow slit & arched door */}
                    <rect x="-10" y="-12" width="3" height="9" rx="1.5" fill="#1F2937" />
                    <path d="M5 17 L5 8 Q9 4 12 8 L12 14 Z" fill="#4B2E14" stroke="#2D1A0B" strokeWidth="1" />
                    {/* Crenellated Battlements */}
                    <polygon
                      points="-21,-27 0,-16 21,-27 0,-38"
                      fill="#D1D5DB"
                      stroke="#4B5563"
                      strokeWidth="1.2"
                    />
                    <polygon points="-21,-27 -14,-23.5 -14,-31 -21,-34.5" fill="#9CA3AF" stroke="#4B5563" strokeWidth="0.9" />
                    <polygon points="-4,-18.5 4,-18.5 4,-25.5 -4,-25.5" fill="#9CA3AF" stroke="#4B5563" strokeWidth="0.9" />
                    <polygon points="14,-23.5 21,-27 21,-34.5 14,-31" fill="#6B7280" stroke="#4B5563" strokeWidth="0.9" />
                    {/* Fluttering Royal Pennant Flag */}
                    <line x1="0" y1="-28" x2="0" y2="-50" stroke="#374151" strokeWidth="2" />
                    <polygon
                      className="iso-flag-wave"
                      points="0,-50 18,-45 0,-39"
                      fill="#E58F2A"
                      stroke="#92400E"
                      strokeWidth="0.8"
                    />
                  </g>
                </g>

                {/* Pocket 5 (Right, Stage 4-5): Golden Chess Knight Monument */}
                <g transform={`translate(${knightAnchor.x}, ${knightAnchor.y})`}>
                  <ellipse cx="0" cy="22" rx="34" ry="15" fill="rgba(12, 28, 13, 0.36)" />
                  {/* Carved Obsidian & Marble Isometric Plinth */}
                  <polygon
                    points="-26,8 0,21 26,8 0,-5"
                    fill="#3E3A36"
                    stroke="#F59E0B"
                    strokeWidth="1.2"
                  />
                  <polygon points="-26,8 0,21 0,28 -26,15" fill="#2A2623" stroke="#1C1917" strokeWidth="1" />
                  <polygon points="0,21 26,8 26,15 0,28" fill="#1C1917" stroke="#11100F" strokeWidth="1" />
                  {/* Upper Marble Step */}
                  <polygon
                    points="-17,5 0,13.5 17,5 0,-3.5"
                    fill="#E7E5E4"
                    stroke="#A8A29E"
                    strokeWidth="1"
                  />
                  <polygon points="-17,5 0,13.5 0,18 -17,9.5" fill="#D6D3D1" />
                  <polygon points="0,13.5 17,5 17,9.5 0,18" fill="#A8A29E" />
                  {/* Sculpted Golden Chess Knight Statue */}
                  <g transform="translate(0, 4)">
                    <ellipse cx="0" cy="2" rx="10" ry="4.5" fill="#B45309" />
                    <path
                      d="M-9 1 C-9 -5, -6 -10, -4 -14 C-7 -15, -11 -13, -12 -16 C-13 -19, -7 -24, -4 -28 L-5 -33 L0 -29 C4 -30, 9 -27, 11 -21 C13 -14, 10 -6, 9 1 Z"
                      fill="url(#isoMap-goldStatue)"
                      stroke="#78350F"
                      strokeWidth="1.3"
                      strokeLinejoin="round"
                    />
                    {/* Knight eye & mane highlight */}
                    <circle cx="-4.5" cy="-21" r="1.2" fill="#451A03" />
                    <path
                      d="M3 -25 C7 -21, 8 -14, 6 -7"
                      fill="none"
                      stroke="#FEF08A"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      opacity="0.8"
                    />
                  </g>
                  {/* Sparkle glints around monument */}
                  <circle cx="-18" cy="-20" r="1.8" fill="#FEF08A" className="iso-water-shimmer" />
                  <circle cx="17" cy="-14" r="1.4" fill="#FDE047" className="iso-water-shimmer" />
                </g>

                {/* Pocket 6 (Left, Stage 5): Enchanted Pine Grove & Warm Lantern Post */}
                <g transform={`translate(${pineLanternAnchor.x}, ${pineLanternAnchor.y})`}>
                  <ellipse cx="0" cy="22" rx="38" ry="16" fill="rgba(12, 28, 13, 0.34)" />
                  {/* Tall Pine Back */}
                  <g transform="translate(-16, -6)">
                    <rect x="-3" y="14" width="6" height="10" fill="#5A3718" />
                    <polygon points="0,-24 14,0 -14,0" fill="#448935" />
                    <polygon points="0,-12 17,12 -17,12" fill="#367229" />
                    <polygon points="0,0 19,20 -19,20" fill="#2A5B20" />
                  </g>
                  {/* Smaller Pine Right */}
                  <g transform="translate(14, 4)">
                    <rect x="-2.5" y="10" width="5" height="8" fill="#5A3718" />
                    <polygon points="0,-16 11,3 -11,3" fill="#4E963D" />
                    <polygon points="0,-5 13,13 -13,13" fill="#38752B" />
                  </g>
                  {/* Warm Wooden Lantern Post */}
                  <g transform="translate(2, 16)">
                    <circle cx="8" cy="-16" r="16" fill="url(#isoMap-lanternAura)" />
                    <line x1="0" y1="8" x2="0" y2="-22" stroke="#4D2D12" strokeWidth="2.8" strokeLinecap="round" />
                    <line x1="0" y1="-21" x2="9" y2="-21" stroke="#4D2D12" strokeWidth="2.2" strokeLinecap="round" />
                    <rect x="5.5" y="-19" width="5.5" height="7" rx="1.2" fill="#FEF08A" stroke="#78350F" strokeWidth="1" />
                  </g>
                </g>
              </>
            )}

            {/* 4B. UPPER ROAD LANDMARKS (Tiles 31..64 across Stages 4..7) */}
            {upperSceneryItems.map((item, idx) => (
              <g key={`upper-scenery-${idx}`} transform={`translate(${item.x}, ${item.y})`}>
                {item.kind === 'pine' && (
                  <>
                    <ellipse cx="0" cy="20" rx="34" ry="14" fill="rgba(12, 28, 13, 0.32)" />
                    <g transform="translate(-12, -4)">
                      <rect x="-2.5" y="12" width="5" height="9" fill="#5A3718" />
                      <polygon points="0,-22 13,0 -13,0" fill="#448935" />
                      <polygon points="0,-10 16,12 -16,12" fill="#357028" />
                    </g>
                    <g transform="translate(14, 4)">
                      <rect x="-2" y="9" width="4" height="7" fill="#5A3718" />
                      <polygon points="0,-15 10,3 -10,3" fill="#4E963D" />
                      <polygon points="0,-4 12,12 -12,12" fill="#38752B" />
                    </g>
                    <g transform="translate(2, 15)">
                      <circle cx="7" cy="-14" r="14" fill="url(#isoMap-lanternAura)" />
                      <line x1="0" y1="6" x2="0" y2="-19" stroke="#4D2D12" strokeWidth="2.4" strokeLinecap="round" />
                      <rect x="4.5" y="-17" width="5" height="6.5" rx="1" fill="#FEF08A" stroke="#78350F" strokeWidth="0.9" />
                    </g>
                  </>
                )}
                {item.kind === 'tower' && (
                  <>
                    <ellipse cx="0" cy="24" rx="30" ry="13" fill="rgba(12, 28, 13, 0.34)" />
                    <rect x="-15" y="-18" width="30" height="40" rx="2" fill="#94A3B8" stroke="#475569" strokeWidth="1.2" />
                    <rect x="-17" y="-23" width="34" height="7" rx="1.2" fill="#CBD5E1" stroke="#475569" strokeWidth="1.1" />
                    <rect x="-5" y="4" width="10" height="18" rx="4" fill="#334155" />
                    <rect x="-4" y="-11" width="8" height="9" rx="1.5" fill="url(#isoMap-windowGlow)" />
                    <line x1="0" y1="-23" x2="0" y2="-40" stroke="#475569" strokeWidth="1.8" />
                    <polygon className="iso-flag-wave" points="0,-40 16,-35 0,-30" fill="#F59E0B" />
                  </>
                )}
                {item.kind === 'knight' && (
                  <>
                    <ellipse cx="0" cy="20" rx="28" ry="12" fill="rgba(12, 28, 13, 0.34)" />
                    <polygon points="0,8 22,18 0,28 -22,18" fill="#D6D3D1" stroke="#78716C" strokeWidth="1.1" />
                    <polygon points="-22,18 0,28 0,34 -22,24" fill="#A8A29E" />
                    <polygon points="22,18 0,28 0,34 22,24" fill="#78716C" />
                    <path
                      d="M-8,16 C-8,6 -11,-5 -2,-13 L2,-18 L5,-13 C11,-11 13,-4 10,4 C7,8 5,11 9,16 Z"
                      fill="url(#isoMap-goldStatue)"
                      stroke="#78350F"
                      strokeWidth="1.2"
                    />
                    <circle cx="-12" cy="-14" r="1.6" fill="#FEF08A" className="iso-water-shimmer" />
                  </>
                )}
                {item.kind === 'pond' && (
                  <>
                    <ellipse cx="0" cy="8" rx="36" ry="20" fill="#1C97D6" stroke="#186A9C" strokeWidth="1.5" />
                    <ellipse cx="-2" cy="6" rx="30" ry="15" fill="#36C2F5" opacity="0.82" />
                    <ellipse cx="-10" cy="4" rx="8" ry="4.5" fill="#4ADE80" stroke="#166534" strokeWidth="0.9" />
                    <ellipse cx="10" cy="11" rx="7" ry="4" fill="#4ADE80" stroke="#166534" strokeWidth="0.9" />
                    <circle cx="-10" cy="2" r="3" fill="#F472B6" />
                    <circle cx="-10" cy="2" r="1.2" fill="#FDE047" />
                  </>
                )}
              </g>
            ))}

            {/* 5. SUMMIT: Grandmaster Victory Arch framing final tile */}
            {showSummitArch && (
              <>
                {/* Right celebratory pine & gold trophy pedestal near tile 29 */}
                <g transform={`translate(${summitBannerAnchor.x}, ${summitBannerAnchor.y})`}>
                  <ellipse cx="0" cy="18" rx="28" ry="12" fill="rgba(12, 28, 13, 0.34)" />
                  <g transform="translate(10, -2)">
                    <rect x="-2.5" y="10" width="5" height="8" fill="#5A3718" />
                    <polygon points="0,-18 12,3 -12,3" fill="#489238" />
                    <polygon points="0,-6 14,13 -14,13" fill="#346D27" />
                  </g>
                  {/* Mini Golden Banner */}
                  <g transform="translate(-14, 14)">
                    <line x1="0" y1="4" x2="0" y2="-24" stroke="#92400E" strokeWidth="2" />
                    <polygon
                      className="iso-flag-wave"
                      points="0,-24 18,-19 0,-13"
                      fill="#FACC15"
                      stroke="#92400E"
                      strokeWidth="0.9"
                    />
                  </g>
                </g>

                {/* Grandmaster Victory Arch behind/above the final Boss tile */}
                <g transform={`translate(${lastCoord.x}, ${lastCoord.y - 44})`}>
                  {/* Arch shadow */}
                  <ellipse cx="0" cy="36" rx="46" ry="14" fill="rgba(12, 28, 13, 0.35)" />
                  {/* Twin Marble & Gold Columns */}
                  <rect x="-38" y="-16" width="11" height="50" rx="2" fill="#E7E5E4" stroke="#78716C" strokeWidth="1.2" />
                  <rect x="-40" y="28" width="15" height="7" rx="1.5" fill="#D6D3D1" stroke="#78716C" strokeWidth="1" />
                  <rect x="27" y="-16" width="11" height="50" rx="2" fill="#D6D3D1" stroke="#78716C" strokeWidth="1.2" />
                  <rect x="25" y="28" width="15" height="7" rx="1.5" fill="#A8A29E" stroke="#78716C" strokeWidth="1" />
                  {/* Curved Royal Arch Span */}
                  <path
                    d="M-38 -14 C-38 -42, 38 -42, 38 -14 L27 -14 C27 -29, -27 -29, -27 -14 Z"
                    fill="url(#isoMap-gold)"
                    stroke="#78350F"
                    strokeWidth="1.3"
                  />
                  {/* Golden Crown Apex */}
                  <path
                    d="M-11 -35 L-13 -45 L-5 -40 L0 -49 L5 -40 L13 -45 L11 -35 Z"
                    fill="#FDE047"
                    stroke="#92400E"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                  />
                  <circle cx="0" cy="-49" r="2" fill="#FFFBEB" />
                  <text
                    x="0"
                    y="-22"
                    textAnchor="middle"
                    fill="#451A03"
                    fontSize="7.5"
                    fontWeight="900"
                    letterSpacing="0.8"
                  >
                    ĐẠI KIỆN TƯỚNG
                  </text>
                </g>
              </>
            )}
          </g>

          {/* LAYER 4: Stage Milestone Wooden Flags / Ribbons */}
          <g className="pointer-events-none">
            {stageMilestones.map(({ idx, label, side }) => {
              const pos = coords[idx];
              if (!pos) return null;
              const isRight = side === 'right';
              const fx = isRight ? Math.min(CANVAS_WIDTH - 64, pos.x + 36) : Math.max(8, pos.x - 92);
              const fy = pos.y - 10;
              return (
                <g key={`stage-flag-${idx}`} transform={`translate(${fx}, ${fy})`}>
                  {/* Wooden stake planted in meadow */}
                  <line
                    x1={isRight ? 6 : 50}
                    y1="10"
                    x2={isRight ? 6 : 50}
                    y2="24"
                    stroke="#5A3718"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  {/* Ribbon board */}
                  <rect
                    x="0"
                    y="0"
                    width="56"
                    height="16"
                    rx="4"
                    fill="#3E2713"
                    stroke="#D9A75B"
                    strokeWidth="1.2"
                  />
                  <text
                    x="28"
                    y="10.8"
                    textAnchor="middle"
                    fill="#FDE8B6"
                    fontSize="8.5"
                    fontWeight="800"
                  >
                    {label}
                  </text>
                </g>
              );
            })}
          </g>

          {/* LAYER 5: 3D Isometric Tiles (Sorted Back-to-Front for True Depth) */}
          <g>
            {sortedTileIndices.map((idx) => {
              const node = normalizedNodes[idx];
              const pos = coords[idx];
              if (!node || !pos) return null;

              const isBoss = node.kind === 'boss';
              const isCompleted = node.completed;
              const isLocked = !node.unlocked && !isCompleted;
              const isActive = idx === targetPawnIdx;
              const isJustCompleted = justCompletedIndex === idx;

              const leftSideFill = isCompleted
                ? '#487922'
                : isBoss
                  ? '#241E1A'
                  : isLocked
                    ? '#5F5445'
                    : '#6C4220';
              const rightSideFill = isCompleted
                ? '#365E18'
                : isBoss
                  ? '#151210'
                  : isLocked
                    ? '#463D32'
                    : '#4F2E14';
              const topFill = isCompleted
                ? isBoss
                  ? 'url(#isoMap-bossDoneTop)'
                  : 'url(#isoMap-doneTop)'
                : isBoss
                  ? 'url(#isoMap-bossTop)'
                  : isLocked
                    ? 'url(#isoMap-lockedTop)'
                    : 'url(#isoMap-woodTop)';
              const rimStroke = isCompleted
                ? '#C6F293'
                : isBoss
                  ? '#F59E0B'
                  : isLocked
                    ? '#DDD4C3'
                    : '#FFF3D4';

              const tileScale = isBoss ? 1.13 : 1;

              // Determine clean Boss floating pill position clamped inside 360px canvas
              const pillW = isCompleted ? 84 : 66;
              let bossPillX = 0;
              let bossPillY = -6;
              if (isBoss) {
                if (idx === normalizedNodes.length - 1 && normalizedNodes.length >= 25) {
                  bossPillX = 32;
                  bossPillY = -2;
                } else if (pos.x <= 150) {
                  bossPillX = Math.max(6 - pos.x, -(pillW + 26));
                } else if (pos.x >= 200) {
                  bossPillX = Math.min(CANVAS_WIDTH - 6 - pillW - pos.x, 26);
                } else {
                  bossPillX = -(pillW + 26);
                  bossPillY = -8;
                }
              }

              return (
                <g key={node.id} transform={`translate(${pos.x}, ${pos.y})`}>
                  {/* Just-Completed Golden-Emerald Burst Halo & 6 Radial Sparkle Stars */}
                  {isJustCompleted && (
                    <g className="pointer-events-none">
                      <ellipse
                        className="iso-tile-halo"
                        cx="0"
                        cy="2"
                        rx="26"
                        ry="16"
                        fill="none"
                        stroke="#FDE047"
                        strokeWidth="3"
                      />
                      {SPARKLE_ANGLES.map((deg) => {
                        const rad = (deg * Math.PI) / 180;
                        const sx = `${(Math.cos(rad) * 34).toFixed(1)}px`;
                        const sy = `${(Math.sin(rad) * 24 - 6).toFixed(1)}px`;
                        return (
                          <g
                            key={`star-${deg}`}
                            className="iso-sparkle-star"
                            style={{ '--sx': sx, '--sy': sy } as React.CSSProperties}
                          >
                            <path
                              d="M0 -5 L1.3 -1.3 L5 0 L1.3 1.3 L0 5 L-1.3 1.3 L-5 0 L-1.3 -1.3 Z"
                              fill={deg % 120 === 0 ? '#FDE047' : '#A3E635'}
                            />
                          </g>
                        );
                      })}
                    </g>
                  )}

                  {/* Active Tile Subtle Pulsing Aura Ring beneath Pawn */}
                  {isActive && !isHopping && (
                    <ellipse
                      className="iso-aura-pulse pointer-events-none"
                      cx="0"
                      cy="3"
                      rx="28"
                      ry="17"
                      fill="none"
                      stroke="#A3E635"
                      strokeWidth="2.4"
                    />
                  )}

                  {/* Interactive 3D Isometric Tile */}
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label={`${node.index}. ${node.titleVi}`}
                    aria-disabled={node.sequenceLocked ? true : undefined}
                    className="iso-tile-btn"
                    style={node.sequenceLocked ? { cursor: 'not-allowed' } : undefined}
                    onClick={() => handleTileClick(node, idx)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleTileClick(node, idx);
                      }
                    }}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx((prev) => (prev === idx ? null : prev))}
                  >
                    <g transform={`scale(${tileScale})`}>
                      {/* Soft elliptical ground shadow */}
                      <ellipse cx="0" cy="14" rx="25" ry="14" fill="rgba(10, 26, 11, 0.48)" />

                      {/* 3D Left & Right Extruded Bark/Obsidian Sides */}
                      <path d={LEFT_SIDE_PATH} fill={leftSideFill} />
                      <path d={RIGHT_SIDE_PATH} fill={rightSideFill} />

                      {/* Subtle vertical wood grain notches on bark sides */}
                      {!isBoss && !isCompleted && (
                        <g stroke="#3A200B" strokeWidth="0.9" opacity="0.55">
                          <line x1="-18" y1="6.5" x2="-18" y2="14" />
                          <line x1="-10" y1="11.5" x2="-10" y2="19" />
                          <line x1="9" y1="11.5" x2="9" y2="19" />
                          <line x1="17" y1="6.5" x2="17" y2="14" />
                        </g>
                      )}

                      {/* Boss golden side corner rivets */}
                      {isBoss && (
                        <g fill="#F59E0B" opacity="0.85">
                          <circle cx="-13" cy="13.5" r="1.3" />
                          <circle cx="13" cy="13.5" r="1.3" />
                        </g>
                      )}

                      {/* Top Isometric Face */}
                      <path
                        d={TOP_DIAMOND_PATH}
                        fill={topFill}
                        stroke={rimStroke}
                        strokeWidth={isBoss ? '1.9' : '1.4'}
                      />

                      {/* Concentric elliptical wood tree rings on uncompleted lesson tiles */}
                      {!isCompleted && !isBoss && (
                        <g fill="none" stroke="#C89346" opacity={isLocked ? 0.28 : 0.55}>
                          <ellipse cx="0" cy="0.4" rx="16.5" ry="9.8" strokeWidth="1" />
                          <ellipse cx="0" cy="0.4" rx="11.2" ry="6.5" strokeWidth="0.85" />
                        </g>
                      )}

                      {/* Boss inlaid golden inner diamond filigree */}
                      {isBoss && (
                        <polygon
                          points="0,-10.5 17.5,0.4 0,11.2 -17.5,0.4"
                          fill="none"
                          stroke={isCompleted ? '#A3E635' : '#F59E0B'}
                          strokeWidth="1"
                          opacity="0.72"
                        />
                      )}

                      {/* Tile Center Symbol: Checkmark / Boss Swords / Number */}
                      {isCompleted ? (
                        <path
                          d="M-6.5 0.5 L-1.8 5.2 L7.2 -4.6"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="3.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ) : isBoss ? (
                        <g transform="translate(0, 0.5)" opacity={isLocked ? 0.42 : 1}>
                          {/* Royal Golden Crossed Swords + Mini Crown */}
                          <path
                            d="M-6.5 -5.5 L6.5 5.5 M6.5 -5.5 L-6.5 5.5"
                            stroke="#FDE047"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                          />
                          <path
                            d="M-5.5 2.5 L-2.5 5.5 M5.5 2.5 L2.5 5.5"
                            stroke="#F59E0B"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          />
                          <circle cx="0" cy="-6.8" r="1.8" fill="#FEF08A" />
                        </g>
                      ) : (
                        <text
                          x="0"
                          y="4.6"
                          textAnchor="middle"
                          fill={isLocked ? '#4B443B' : '#532F11'}
                          fontSize="12.5"
                          fontWeight="900"
                          style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
                        >
                          {node.index}
                        </text>
                      )}

                      {/* Lock Badge on Locked Lesson & Locked Boss Tiles */}
                      {isLocked && (
                        <g
                          transform={isBoss ? 'translate(13.5, -8.5)' : 'translate(13, -8)'}
                          opacity={hoveredIdx === idx ? 1 : 0.85}
                        >
                          <circle
                            cx="0"
                            cy="0"
                            r="5.5"
                            fill="#2A2622"
                            stroke={isBoss ? '#F59E0B' : '#9C907A'}
                            strokeWidth="1"
                          />
                          <rect x="-2.4" y="-0.6" width="4.8" height="3.8" rx="0.8" fill="#E5DFD5" />
                          <path
                            d="M-1.5 -0.6 V-2.1 A1.5 1.5 0 0 1 1.5 -2.1 V-0.6"
                            fill="none"
                            stroke="#E5DFD5"
                            strokeWidth="1.1"
                          />
                        </g>
                      )}
                    </g>
                  </g>

                  {/* Clean Floating Boss Pill Badge */}
                  {isBoss && (
                    <g
                      className="pointer-events-none"
                      transform={`translate(${bossPillX}, ${bossPillY})`}
                      filter="url(#isoMap-softShadow)"
                    >
                      <rect
                        x="0"
                        y="-9"
                        width={pillW}
                        height="18"
                        rx="9"
                        fill={isCompleted ? '#1F3B17' : '#211D18'}
                        stroke={isCompleted ? '#82BD4B' : '#F59E0B'}
                        strokeWidth="1.2"
                      />
                      <text
                        x={pillW / 2}
                        y="3.1"
                        textAnchor="middle"
                        fill={isCompleted ? '#C6F293' : '#FCD34D'}
                        fontSize={isCompleted ? '7.8' : '8.4'}
                        fontWeight="800"
                      >
                        {isCompleted
                          ? `✓ Thắng Bot ${node.bossElo ?? ''}`
                          : `Bot ${node.bossElo ?? ''}`}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          {/* LAYER 6: Landing Shockwave Ring & Golden Stardust Hop Trail */}
          <g className="pointer-events-none">
            {shockwaveAt && (
              <g key={shockwaveAt.key} transform={`translate(${shockwaveAt.x}, ${shockwaveAt.y})`}>
                <ellipse
                  className="iso-shockwave"
                  cx="0"
                  cy="2"
                  rx="24"
                  ry="14"
                  fill="none"
                  stroke="#A3E635"
                  strokeWidth="3.2"
                />
                <ellipse
                  className="iso-shockwave"
                  cx="0"
                  cy="2"
                  rx="17"
                  ry="10"
                  fill="none"
                  stroke="#FDE047"
                  strokeWidth="2.2"
                />
              </g>
            )}

            {/* 7 Glowing Golden Stardust Trail Dots driven directly at 60fps during hop */}
            {Array.from({ length: TRAIL_DOT_COUNT }).map((_, i) => (
              <circle
                key={`trail-${i}`}
                ref={(el) => {
                  trailDotsRef.current[i] = el;
                }}
                cx={activeCoord.x}
                cy={activeCoord.y}
                r="2.8"
                fill={i % 2 === 0 ? '#FEF08A' : '#F5C563'}
                opacity="0"
              />
            ))}
          </g>

          {/* LAYER 7: Glossy 3D Emerald Green Pawn + Speech Badge */}
          <g className="pointer-events-none">
            {/* Independent flat ground shadow that glides & shrinks during parabolic arc */}
            <ellipse
              ref={pawnShadowRef}
              cx={activeCoord.x}
              cy={activeCoord.y + 3}
              rx="13"
              ry="6.5"
              fill="rgba(8, 22, 9, 0.52)"
              opacity="0.5"
            />

            {/* Animated Position Wrapper */}
            <g
              ref={pawnPosGroupRef}
              transform={`translate(${activeCoord.x}, ${activeCoord.y})`}
            >
              {/* Idle Breathing Float Wrapper (pauses while actively hopping) */}
              <g className={isHopping ? undefined : 'iso-pawn-idle'}>
                {/* Elastic Squash/Stretch Scale Wrapper anchored at Pawn base (0, 2) */}
                <g ref={pawnScaleGroupRef} transform="scale(1, 1)">
                  {/* Floating White Miniature Square Speech Badge above Pawn's Head */}
                  <g transform="translate(0, -56)" filter="url(#isoMap-softShadow)">
                    <rect
                      x="-10"
                      y="-10"
                      width="20"
                      height="19"
                      rx="4"
                      fill="#FFFFFF"
                      stroke="#CBD5E1"
                      strokeWidth="0.9"
                    />
                    <polygon points="-3,9 3,9 0,13" fill="#FFFFFF" />
                    {/* Mini Pawn glyph inside speech badge */}
                    <g transform="translate(0, 0.5)" fill="#52525B">
                      <circle cx="0" cy="-4.8" r="2.3" />
                      <path d="M-4.2 5.2 C-4.2 1.8, -2 0.2, -1.6 -1.8 L1.6 -1.8 C2 0.2, 4.2 1.8, 4.2 5.2 Z" />
                    </g>
                  </g>

                  {/* 3D Glossy Emerald Green Staunton Pawn */}
                  <g transform="translate(0, 2)">
                    {/* Stepped Base Rim */}
                    <ellipse
                      cx="0"
                      cy="0"
                      rx="12.5"
                      ry="5.8"
                      fill="#2A6918"
                      stroke="#173D0D"
                      strokeWidth="1.2"
                    />
                    <ellipse cx="0" cy="-2" rx="11.5" ry="5" fill="#4BA82E" />
                    {/* Sculpted Tapered Body */}
                    <path
                      d="M-10.2 -2.2 C-10.2 -11, -5.2 -16.5, -4 -22 L4 -22 C5.2 -16.5, 10.2 -11, 10.2 -2.2 C6.5 1.2, -6.5 1.2, -10.2 -2.2 Z"
                      fill="url(#isoMap-pawnBody)"
                      stroke="#1B4710"
                      strokeWidth="1.3"
                    />
                    {/* Collar Ring */}
                    <ellipse
                      cx="0"
                      cy="-22"
                      rx="6.2"
                      ry="2.6"
                      fill="#74CF46"
                      stroke="#1B4710"
                      strokeWidth="1.1"
                    />
                    {/* Glossy Spherical Head */}
                    <circle
                      cx="0"
                      cy="-30.5"
                      r="8.2"
                      fill="url(#isoMap-pawnHead)"
                      stroke="#1B4710"
                      strokeWidth="1.3"
                    />
                    {/* Bright White Specular Highlights */}
                    <ellipse
                      cx="-2.8"
                      cy="-33.2"
                      rx="2.6"
                      ry="1.7"
                      transform="rotate(-28 -2.8 -33.2)"
                      fill="#FFFFFF"
                      opacity="0.78"
                    />
                    <path
                      d="M-5.2 -7 C-4.8 -12.5, -3.2 -16.5, -2.5 -19.5"
                      fill="none"
                      stroke="#D9F99D"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      opacity="0.6"
                    />
                  </g>
                </g>
              </g>
            </g>
          </g>
        </svg>

        {/* Crisp Hover Tooltip Overlay (clamped safely inside 360px canvas) */}
        {hoveredNode && hoveredCoord && (
          <div
            className="pointer-events-none absolute z-40 max-w-[230px] -translate-x-1/2 rounded-lg border border-[#F5C563]/45 bg-[#1F1D1A]/95 px-2.5 py-1.5 text-center shadow-lg backdrop-blur-sm"
            style={{
              left: `${Math.max(118, Math.min(CANVAS_WIDTH - 118, hoveredCoord.x))}px`,
              top: `${Math.max(8, hoveredCoord.y - 54)}px`,
            }}
          >
            <div className="text-[11px] font-extrabold leading-snug text-white">
              {hoveredNode.titleVi}
            </div>
            <div className="mt-0.5 text-[10px] font-semibold text-[#C8C6C2]">
              {hoveredNode.completed ? (
                'Đã hoàn thành ✓'
              ) : hoveredNode.sequenceLocked || !hoveredNode.unlocked ? (
                <span className="inline-flex items-center justify-center">
                  <span>
                    {hoveredNode.prerequisiteIndex
                      ? `Hoàn thành Ải #${hoveredNode.prerequisiteIndex} trước để mở`
                      : 'Hoàn thành ải trước để mở khóa'}
                  </span>
                  <GameIcon name="padlock" className="inline h-3 w-3 ml-1 text-[#F5C563]" />
                </span>
              ) : hoveredNode.kind === 'boss' ? (
                `Thách đấu Bot ${hoveredNode.bossElo ?? ''} Elo`
              ) : (
                `Ải #${hoveredNode.index} • Nhấn để vào bài`
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
