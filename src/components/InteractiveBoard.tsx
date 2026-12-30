import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { Check } from 'lucide-react';
import { GameIcon } from './GameIcon';
import {
  FILES,
  getCompanionRookCastleMove,
  getKingSquare,
  getLegalTargetsFromSquare,
  getPremoveTargetsFromSquare,
  normalizeCastleTargetSquare,
  normalizePremoveTargetSquare,
  parseUciMove,
  RANKS,
} from '@/core/chess/boardUtils';
import { isKnightJumpGeometry } from '@/core/coach/boardAnnotations';
import { BOARD_THEMES } from '@/shared/constants';
import type {
  BoardArrowAnnotation,
  BoardArrowColor,
  BoardMoveQualityBadge,
  BoardThemeId,
} from '@/shared/types';
import { useApp } from '@/state/AppContext';
import {
  playMoveSound,
  playPieceSpawnCascadeSound,
  stopPieceSpawnCascadeSound,
} from '@/utils/chessSounds';
import { ChessPieceSvg } from './ChessPieces';
import { MoveQualityIcon } from './MoveQualityIcon';

export interface MoveRewardPopup {
  square: string;
  xpText: string;
  labelVi: string;
}

export interface SolvedCelebration {
  targetSquare: string;
  xpGain?: number;
  isCheckmate?: boolean;
  winnerKingSquare?: string;
  loserKingSquare?: string;
  labelVi?: string;
  badgeKind?: 'check' | 'brilliant' | 'tricky' | 'mistake' | 'blunder';
}

export interface LevelCompleteBanner {
  badgeNumber?: string;
  titleVi: string;
  subtitleVi?: string;
  xpGain?: number;
}

interface InteractiveBoardProps {
  fen: string;
  orientation?: 'white' | 'black';
  interactive?: boolean;
  lastMoveUci?: string | null;
  arrowUci?: string | null;
  /** Multi-arrow Chess.com tactical/positional pressure & refutation annotations */
  arrows?: BoardArrowAnnotation[];
  /** Highlights the piece to move on Hint Click 1 before revealing the full arrow on Hint Click 2 */
  hintPieceSquare?: string | null;
  highlightedSquares?: string[];
  stepFootprints?: string[];
  themeOverride?: BoardThemeId;
  /** Optional subtle center board emblem/watermark rendered above square backgrounds and below pieces */
  boardWatermark?: React.ReactNode;
  moveRewardPopup?: MoveRewardPopup | null;
  moveQualityBadge?: BoardMoveQualityBadge | null;
  kingCrownColor?: 'w' | 'b' | null;
  solvedCelebration?: SolvedCelebration | null;
  levelCompleteBanner?: LevelCompleteBanner | null;
  onAttemptMove?: (from: Square, to: Square, promotion?: PieceSymbol) => void;
  /**
   * Optional pre-move FEN (`activeMove.fenBefore`) in Game Review so the player can ALSO grab and drag
   * pieces of the side that just moved to test an alternative move on the spot (e.g. even on Stalemate/Checkmate).
   */
  alternateOriginFen?: string | null;
  onAttemptAlternateMove?: (from: Square, to: Square, promotion?: PieceSymbol) => void;
  /** Optional raw square click callback used by Coordinate Vision 60s drills */
  onRawSquareClick?: (sq: Square) => void;
  /** Hide pieces while keeping board & coordinates visible (optional blindfold/coordinate mode) */
  hidePieces?: boolean;
  /** Show 4-piece promotion picker (Q/N/R/B) on pawn promotion; defaults to true */
  enablePromotionPicker?: boolean;
  allowPremove?: boolean;
  playerColor?: 'w' | 'b';
  onPremoveStateChange?: (premove: { from: Square; to: Square } | null) => void;
  /** Incremented by parent views on explicit "Ván mới" / "Đổi bên" / new challenge resets */
  spawnNonce?: number;
  /** Suppress automatic majorPositionReset spawn during active timed Blitz puzzle sprints */
  disableAutoResetSpawn?: boolean;
  useViewportSizing?: boolean;
  sizeClassName?: string;
  className?: string;
}

const CONFETTI_PARTICLES = Array.from({ length: 18 }, (_, i) => {
  const colors = ['#81B64C', '#F0B323', '#38BDF8', '#F472B6', '#FACC15', '#A78BFA'];
  const leftPct = 6 + ((i * 5.2) % 88);
  const delaySec = ((i * 0.13) % 1.4).toFixed(2);
  const durationSec = (1.85 + (i % 4) * 0.28).toFixed(2);
  const driftPx = (i % 2 === 0 ? 1 : -1) * (14 + (i % 5) * 9);
  const isRect = i % 3 !== 0;
  return {
    id: i,
    color: colors[i % colors.length],
    leftPct,
    delaySec,
    durationSec,
    driftPx,
    width: isRect ? 8 : 6,
    height: isRect ? 12 : 6,
    rounded: isRect ? '2px' : '9999px',
  };
});

function squareToGrid(sq: string, orientation: 'white' | 'black'): { col: number; row: number } {
  const fileIdx = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const rankIdx = RANKS.indexOf(sq[1] as (typeof RANKS)[number]);
  if (orientation === 'white') {
    return { col: fileIdx, row: rankIdx };
  }
  return { col: 7 - fileIdx, row: 7 - rankIdx };
}

function isValidSquareName(sq: string | undefined | null): sq is string {
  if (!sq || sq.length !== 2) return false;
  return (
    FILES.includes(sq[0] as (typeof FILES)[number]) &&
    RANKS.includes(sq[1] as (typeof RANKS)[number])
  );
}

const ARROW_COLOR_HEX: Record<BoardArrowColor, string> = {
  orange: '#FFA800',
  green: '#81B64C',
  red: '#FA412D',
  blue: '#749BBF',
  teal: '#26C2A3',
  purple: '#913AFF',
};

type UserMarkColor = 'orange' | 'green' | 'red' | 'blue';

const USER_MARK_HEX: Record<UserMarkColor, string> = {
  orange: '#F5A623',
  green: '#81B64C',
  blue: '#3B82F6',
  red: '#EB5B4B',
};

export interface PieceSpawnScheduleItem {
  sq: Square;
  delayMs: number;
}

export function isAnimatedShopPieceTheme(themeId: string | undefined | null): themeId is 'sweet' | 'wizard' {
  return themeId === 'sweet' || themeId === 'wizard';
}

/**
 * Computes Chess-in-the-Park diagonal wave spawn delays (`a1 -> a2/b1 -> b2/c1 ... -> h7`)
 * across all occupied squares of `fen` for the given `orientation`.
 */
export function computePieceSpawnSchedule(
  fen: string,
  orientation: 'white' | 'black' = 'white',
): PieceSpawnScheduleItem[] {
  let board: Chess;
  try {
    board = new Chess(fen);
  } catch {
    board = new Chess();
  }

  const raw: Array<{ sq: Square; wave: number }> = [];
  for (const rank of RANKS) {
    for (const file of FILES) {
      const sq = `${file}${rank}` as Square;
      if (!board.get(sq)) continue;
      const { col, row } = squareToGrid(sq, orientation);
      // Player's bottom half sweeps from bottom-left (col=0,row=7) up-and-right;
      // Opponent's top half sweeps left-to-right 1.35 beats later so all 32 pieces pop in ~650ms.
      const wave =
        row >= 4 ? col + (7 - row) * 0.72 : col + row * 0.72 + 1.35;
      raw.push({ sq, wave });
    }
  }

  if (raw.length === 0) return [];
  raw.sort((a, b) => a.wave - b.wave);
  const minWave = raw[0].wave;
  return raw.map((item) => ({
    sq: item.sq,
    delayMs: Math.round((item.wave - minWave) * 72),
  }));
}

function countDifferingBoardSquares(fenA: string | null, fenB: string): number {
  if (!fenA) return 64;
  if (fenA.split(' ')[0] === fenB.split(' ')[0]) return 0;
  try {
    const a = new Chess(fenA);
    const b = new Chess(fenB);
    let diff = 0;
    for (const rank of RANKS) {
      for (const file of FILES) {
        const sq = `${file}${rank}` as Square;
        const pa = a.get(sq);
        const pb = b.get(sq);
        const ka = pa ? `${pa.color}${pa.type}` : '';
        const kb = pb ? `${pb.color}${pb.type}` : '';
        if (ka !== kb) diff += 1;
      }
    }
    return diff;
  } catch {
    return 64;
  }
}

function resolveRightClickColor(e: {
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}): UserMarkColor {
  if (e.shiftKey) return 'green';
  if (e.altKey) return 'blue';
  if (e.ctrlKey || e.metaKey) return 'red';
  return 'orange';
}

export const InteractiveBoard: React.FC<InteractiveBoardProps> = ({
  fen,
  orientation = 'white',
  interactive = true,
  lastMoveUci = null,
  arrowUci = null,
  arrows = [],
  hintPieceSquare = null,
  highlightedSquares = [],
  stepFootprints,
  themeOverride,
  boardWatermark = null,
  moveRewardPopup = null,
  moveQualityBadge = null,
  kingCrownColor = null,
  solvedCelebration = null,
  levelCompleteBanner = null,
  onAttemptMove,
  alternateOriginFen = null,
  onAttemptAlternateMove,
  onRawSquareClick,
  hidePieces = false,
  enablePromotionPicker = true,
  allowPremove = false,
  playerColor,
  onPremoveStateChange,
  spawnNonce = 0,
  disableAutoResetSpawn = false,
  useViewportSizing = true,
  sizeClassName,
  className = '',
}) => {
  const { boardTheme, pieceTheme, pieceSpawnNonce } = useApp();
  const theme = BOARD_THEMES[themeOverride ?? boardTheme];
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [selectedOriginMode, setSelectedOriginMode] = useState<'primary' | 'alt'>('primary');
  const [premoveSelectedSquare, setPremoveSelectedSquare] = useState<Square | null>(null);
  const [queuedPremove, setQueuedPremove] = useState<{ from: Square; to: Square } | null>(null);
  const [dragFrom, setDragFrom] = useState<Square | null>(null);
  const [pointerSessionActive, setPointerSessionActive] = useState<boolean>(false);
  const [activePieceDrag, setActivePieceDrag] = useState<{
    from: Square;
    color: 'w' | 'b';
    type: PieceSymbol;
    mode: 'primary' | 'alt' | 'premove';
    xPx: number;
    yPx: number;
    hoverSq: Square | null;
  } | null>(null);
  const [userArrows, setUserArrows] = useState<BoardArrowAnnotation[]>([]);
  const [userMarkedSquares, setUserMarkedSquares] = useState<Record<string, UserMarkColor>>({});
  const [rightDragPreview, setRightDragPreview] = useState<{
    from: Square;
    to: Square;
    color: UserMarkColor;
  } | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: 'w' | 'b';
    mode?: 'primary' | 'alt';
  } | null>(null);
  const rightDragFromRef = useRef<Square | null>(null);
  const rightDragColorRef = useRef<UserMarkColor>('orange');
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const pointerSessionRef = useRef<{
    pointerId: number;
    from: Square;
    color: 'w' | 'b';
    type: PieceSymbol;
    mode: 'primary' | 'alt' | 'premove';
    startClientX: number;
    startClientY: number;
    wasAlreadySelected: boolean;
    dragging: boolean;
  } | null>(null);
  const justPointerSelectedRef = useRef<{ sq: Square; wasAlreadySelected: boolean } | null>(null);
  const suppressClickAfterDragRef = useRef<boolean>(false);

  const pieceRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const trailSvgRef = useRef<SVGSVGElement | null>(null);
  const trailPolyRef = useRef<SVGPolygonElement | null>(null);
  const trailCircleRef = useRef<SVGCircleElement | null>(null);
  const trailGradRef = useRef<SVGLinearGradientElement | null>(null);
  const trailGradIdRef = useRef<string>(`ct-trail-grad-${Math.random().toString(36).slice(2, 9)}`);
  const lastAnimatedMoveRef = useRef<string | null>(null);
  const prevSpawnSnapshotRef = useRef<{
    mounted: boolean;
    fen: string;
    pieceTheme: string;
    pieceSpawnNonce: number;
    spawnNonce: number;
  }>({
    mounted: false,
    fen,
    pieceTheme,
    pieceSpawnNonce,
    spawnNonce,
  });

  useEffect(() => {
    return () => {
      stopPieceSpawnCascadeSound();
    };
  }, []);
  const premoveExecTimerRef = useRef<number | null>(null);
  const onPremoveStateChangeRef = useRef(onPremoveStateChange);
  onPremoveStateChangeRef.current = onPremoveStateChange;
  const fenRef = useRef(fen);
  fenRef.current = fen;
  const interactiveRef = useRef(interactive);
  interactiveRef.current = interactive;
  const tryMoveRef = useRef<(from: Square, to: Square) => void>(() => {});

  useEffect(() => {
    return () => {
      if (premoveExecTimerRef.current !== null) {
        window.clearTimeout(premoveExecTimerRef.current);
        premoveExecTimerRef.current = null;
      }
    };
  }, []);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const altChess = useMemo(() => {
    if (!alternateOriginFen) return null;
    try {
      return new Chess(alternateOriginFen);
    } catch {
      return null;
    }
  }, [alternateOriginFen]);

  const resolvedPlayerColor: 'w' | 'b' = playerColor ?? (orientation === 'black' ? 'b' : 'w');
  const isPlayerTurn = chess.turn() === resolvedPlayerColor;
  const isGameOver = chess.isGameOver();
  const canPremove = Boolean(allowPremove) && !isPlayerTurn && !isGameOver;

  const isAltMovableSquare = useCallback(
    (sq: Square): boolean => {
      if (!interactive || canPremove || !altChess || !onAttemptAlternateMove) return false;
      const pMain = chess.get(sq);
      const pAlt = altChess.get(sq);
      if (!pMain || !pAlt) return false;
      if (pMain.color !== pAlt.color || pMain.type !== pAlt.type) return false;
      if (pAlt.color !== altChess.turn() || pMain.color === chess.turn()) return false;
      const t = getLegalTargetsFromSquare(altChess, sq);
      return t.emptyTargets.size > 0 || t.captureTargets.size > 0 || t.castleRookTargets.size > 0;
    },
    [altChess, canPremove, chess, interactive, onAttemptAlternateMove],
  );

  useEffect(() => {
    onPremoveStateChangeRef.current?.(queuedPremove);
  }, [queuedPremove]);

  useEffect(() => {
    if (isPlayerTurn || !allowPremove || isGameOver) {
      setPremoveSelectedSquare(null);
    }
    if (!allowPremove || isGameOver) {
      setQueuedPremove(null);
    }
    if (canPremove) {
      setSelectedSquare(null);
    }
  }, [allowPremove, canPremove, isGameOver, isPlayerTurn]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQueuedPremove(null);
        setPremoveSelectedSquare(null);
        setSelectedSquare(null);
        setPendingPromotion(null);
        rightDragFromRef.current = null;
        setRightDragPreview(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const resolveSquareFromClientPoint = useCallback(
    (clientX: number, clientY: number): Square | null => {
      const el = boardContainerRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return null;
      }
      const col = Math.min(
        7,
        Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)),
      );
      const row = Math.min(
        7,
        Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)),
      );
      const file = orientation === 'white' ? FILES[col] : FILES[7 - col];
      const rank = orientation === 'white' ? RANKS[row] : RANKS[7 - row];
      return `${file}${rank}` as Square;
    },
    [orientation],
  );

  const commitRightClickAnnotation = useCallback(
    (fromSq: Square, toSq: Square, finalColor: UserMarkColor) => {
      if (fromSq === toSq) {
        setUserMarkedSquares((prev) => {
          const next = { ...prev };
          if (next[toSq] === finalColor) {
            delete next[toSq];
          } else {
            next[toSq] = finalColor;
          }
          return next;
        });
      } else {
        setUserArrows((prev) => {
          const existingIdx = prev.findIndex((a) => a.from === fromSq && a.to === toSq);
          if (existingIdx >= 0) {
            const existingColor = prev[existingIdx].color ?? 'orange';
            if (existingColor === finalColor) {
              return prev.filter((_, idx) => idx !== existingIdx);
            }
            const next = [...prev];
            next[existingIdx] = {
              ...next[existingIdx],
              color: finalColor,
            };
            return next;
          }
          return [
            ...prev,
            {
              from: fromSq,
              to: toSq,
              color: finalColor,
              isKnightL: isKnightJumpGeometry(fromSq, toSq),
            },
          ];
        });
      }
    },
    [],
  );

  const isRightDragging = rightDragPreview !== null;
  useEffect(() => {
    if (!isRightDragging) return;
    const handleWindowMouseMove = (ev: MouseEvent) => {
      const fromSq = rightDragFromRef.current;
      if (!fromSq) return;
      const targetSq = resolveSquareFromClientPoint(ev.clientX, ev.clientY);
      if (!targetSq) return;
      const hasMod = ev.shiftKey || ev.altKey || ev.ctrlKey || ev.metaKey;
      const color = hasMod ? resolveRightClickColor(ev) : rightDragColorRef.current;
      setRightDragPreview((prev) =>
        prev && prev.from === fromSq && prev.to === targetSq && prev.color === color
          ? prev
          : { from: fromSq, to: targetSq, color },
      );
    };
    const handleWindowMouseUp = (ev: MouseEvent) => {
      const fromSq = rightDragFromRef.current;
      if (!fromSq) {
        setRightDragPreview(null);
        return;
      }
      const hasMod = ev.shiftKey || ev.altKey || ev.ctrlKey || ev.metaKey;
      const finalColor = hasMod ? resolveRightClickColor(ev) : rightDragColorRef.current;
      const targetSq = resolveSquareFromClientPoint(ev.clientX, ev.clientY);
      rightDragFromRef.current = null;
      setRightDragPreview(null);
      if (targetSq) {
        commitRightClickAnnotation(fromSq, targetSq, finalColor);
      }
    };
    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, [commitRightClickAnnotation, isRightDragging, resolveSquareFromClientPoint]);

  const { emptyTargets, captureTargets, castleRookTargets } = useMemo(() => {
    if (!selectedSquare || !interactive || canPremove) {
      return {
        emptyTargets: new Set<string>(),
        captureTargets: new Set<string>(),
        castleRookTargets: new Set<string>(),
      };
    }
    if (selectedOriginMode === 'alt' && altChess && isAltMovableSquare(selectedSquare)) {
      const rawAlt = getLegalTargetsFromSquare(altChess, selectedSquare);
      const mappedEmpty = new Set<string>();
      const mappedCapture = new Set<string>();
      for (const sqName of [...rawAlt.emptyTargets, ...rawAlt.captureTargets]) {
        if (chess.get(sqName as Square)) {
          mappedCapture.add(sqName);
        } else {
          mappedEmpty.add(sqName);
        }
      }
      return {
        emptyTargets: mappedEmpty,
        captureTargets: mappedCapture,
        castleRookTargets: rawAlt.castleRookTargets,
      };
    }
    return getLegalTargetsFromSquare(chess, selectedSquare);
  }, [
    altChess,
    canPremove,
    chess,
    interactive,
    isAltMovableSquare,
    selectedOriginMode,
    selectedSquare,
  ]);

  const premoveTargets = useMemo(
    () =>
      canPremove && premoveSelectedSquare
        ? getPremoveTargetsFromSquare(fen, premoveSelectedSquare, resolvedPlayerColor)
        : new Set<string>(),
    [canPremove, fen, premoveSelectedSquare, resolvedPlayerColor],
  );

  const lastParsed = useMemo(() => (lastMoveUci ? parseUciMove(lastMoveUci) : null), [lastMoveUci]);
  const arrowParsed = useMemo(() => (arrowUci ? parseUciMove(arrowUci) : null), [arrowUci]);
  const checkedKingSq = useMemo(() => {
    if (!chess.inCheck()) return null;
    return getKingSquare(chess, chess.turn());
  }, [chess]);

  const crownedKingSq = useMemo(() => {
    if (!kingCrownColor) return null;
    return getKingSquare(chess, kingCrownColor);
  }, [chess, kingCrownColor]);

  // Chess-in-the-Park diagonal piece pop-drop cascade + tactile pop-tok audio for purchased sets ('sweet' & 'wizard')
  useLayoutEffect(() => {
    const prev = prevSpawnSnapshotRef.current;
    const isFirstMount = !prev.mounted;
    const themeChangedToShop = prev.pieceTheme !== pieceTheme && isAnimatedShopPieceTheme(pieceTheme);
    const explicitNonceBumped =
      prev.pieceSpawnNonce !== pieceSpawnNonce || prev.spawnNonce !== spawnNonce;
    const majorPositionReset =
      !disableAutoResetSpawn &&
      !isFirstMount &&
      !lastMoveUci &&
      prev.fen.split(' ')[0] !== fen.split(' ')[0] &&
      countDifferingBoardSquares(prev.fen, fen) >= 6;

    prevSpawnSnapshotRef.current = {
      mounted: true,
      fen,
      pieceTheme,
      pieceSpawnNonce,
      spawnNonce,
    };

    if (hidePieces || !isAnimatedShopPieceTheme(pieceTheme)) return;
    if (!interactive && !useViewportSizing) return;

    const shouldSpawn =
      isFirstMount || themeChangedToShop || explicitNonceBumped || majorPositionReset;
    if (!shouldSpawn) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const schedule = computePieceSpawnSchedule(fen, orientation);
    if (schedule.length === 0) return;

    if (!reducedMotion) {
      for (const item of schedule) {
        const el = pieceRefs.current[item.sq];
        if (!el || typeof el.animate !== 'function') continue;
        if (typeof el.getAnimations === 'function') {
          el.getAnimations().forEach((a) => a.cancel());
        }
        el.animate(
          [
            {
              opacity: 0,
              transform: 'translate3d(0, -44%, 0) scale3d(0.3, 0.3, 1)',
            },
            {
              opacity: 1,
              transform: 'translate3d(0, 5.5%, 0) scale3d(1.13, 0.88, 1)',
              offset: 0.48,
            },
            {
              opacity: 1,
              transform: 'translate3d(0, -2.5%, 0) scale3d(0.96, 1.04, 1)',
              offset: 0.76,
            },
            {
              opacity: 1,
              transform: 'translate3d(0, 0, 0) scale3d(1, 1, 1)',
            },
          ],
          {
            duration: 235,
            delay: item.delayMs,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'backwards',
          },
        );
      }
    }

    // Align audio pop-toks with exact board-contact offset (~108ms after each piece drop begins)
    const impactOffsetsSec = schedule.map((item) => (item.delayMs + 108) / 1000);
    playPieceSpawnCascadeSound(impactOffsetsSec, pieceTheme);
  }, [
    disableAutoResetSpawn,
    fen,
    hidePieces,
    interactive,
    lastMoveUci,
    orientation,
    pieceSpawnNonce,
    pieceTheme,
    spawnNonce,
    useViewportSizing,
  ]);

  // Pure GPU-compositor piece glide + soft landing cushion + imperative SVG motion trail (ZERO extra React re-renders!)
  useLayoutEffect(() => {
    if (!lastMoveUci || !lastParsed) {
      lastAnimatedMoveRef.current = null;
      return;
    }
    const animKey = `${fen}|${lastMoveUci}`;
    if (lastAnimatedMoveRef.current === animKey) return;
    lastAnimatedMoveRef.current = animKey;

    const fromGrid = squareToGrid(lastParsed.from, orientation);
    const toGrid = squareToGrid(lastParsed.to, orientation);
    const dxPct = (fromGrid.col - toGrid.col) * 100;
    const dyPct = (fromGrid.row - toGrid.row) * 100;

    if (dxPct === 0 && dyPct === 0) return;

    // 1. Imperatively update golden directional trail SVG & animate opacity on GPU (no setState / no 64-square re-render!)
    const svgEl = trailSvgRef.current;
    const polyEl = trailPolyRef.current;
    const circleEl = trailCircleRef.current;
    const gradEl = trailGradRef.current;
    if (svgEl && polyEl && circleEl && gradEl) {
      const x1 = fromGrid.col * 100 + 50;
      const y1 = fromGrid.row * 100 + 50;
      const x2 = toGrid.col * 100 + 50;
      const y2 = toGrid.row * 100 + 50;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy);
      if (dist >= 1) {
        const px = -dy / dist;
        const py = dx / dist;
        const tailHalf = 7;
        const headHalf = 22;
        const pts = [
          `${x1 + px * tailHalf},${y1 + py * tailHalf}`,
          `${x2 + px * headHalf},${y2 + py * headHalf}`,
          `${x2 - px * headHalf},${y2 - py * headHalf}`,
          `${x1 - px * tailHalf},${y1 - py * tailHalf}`,
        ].join(' ');

        gradEl.setAttribute('x1', String(x1));
        gradEl.setAttribute('y1', String(y1));
        gradEl.setAttribute('x2', String(x2));
        gradEl.setAttribute('y2', String(y2));
        polyEl.setAttribute('points', pts);
        circleEl.setAttribute('cx', String(x2));
        circleEl.setAttribute('cy', String(y2));

        if (typeof svgEl.getAnimations === 'function') {
          svgEl.getAnimations().forEach((a) => a.cancel());
        }
        if (typeof svgEl.animate === 'function') {
          svgEl.animate([{ opacity: 0.74 }, { opacity: 0 }], {
            duration: 340,
            easing: 'ease-out',
            fill: 'forwards',
          });
        }
      }
    }

    // 2. Unified transform-only GPU glide + soft landing cushion (no CSS filter keyframe repaint, cancels stacked animations!)
    const el = pieceRefs.current[lastParsed.to];
    if (el && typeof el.animate === 'function') {
      if (typeof el.getAnimations === 'function') {
        el.getAnimations().forEach((a) => a.cancel());
      }
      el.animate(
        [
          {
            transform: `translate3d(${dxPct}%, ${dyPct}%, 0) scale3d(1.07, 1.07, 1)`,
          },
          {
            transform: 'translate3d(0%, 0%, 0) scale3d(1.02, 1.02, 1)',
            offset: 0.76,
          },
          {
            transform: 'translate3d(0%, 0%, 0) scale3d(0.975, 0.975, 1)',
            offset: 0.89,
          },
          {
            transform: 'translate3d(0%, 0%, 0) scale3d(1, 1, 1)',
          },
        ],
        {
          duration: 280,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        },
      );
    }

    // 3. Companion Rook simultaneous GPU glide during castling
    const companion = getCompanionRookCastleMove(lastParsed.from, lastParsed.to);
    if (companion && chess.get(lastParsed.to)?.type === 'k') {
      const rookFromGrid = squareToGrid(companion.rookFrom, orientation);
      const rookToGrid = squareToGrid(companion.rookTo, orientation);
      const rookDxPct = (rookFromGrid.col - rookToGrid.col) * 100;
      const rookDyPct = (rookFromGrid.row - rookToGrid.row) * 100;
      const rookEl = pieceRefs.current[companion.rookTo];
      if (rookEl && typeof rookEl.animate === 'function' && (rookDxPct !== 0 || rookDyPct !== 0)) {
        if (typeof rookEl.getAnimations === 'function') {
          rookEl.getAnimations().forEach((a) => a.cancel());
        }
        rookEl.animate(
          [
            {
              transform: `translate3d(${rookDxPct}%, ${rookDyPct}%, 0) scale3d(1.05, 1.05, 1)`,
            },
            {
              transform: 'translate3d(0%, 0%, 0) scale3d(0.98, 0.98, 1)',
              offset: 0.86,
            },
            {
              transform: 'translate3d(0%, 0%, 0) scale3d(1, 1, 1)',
            },
          ],
          {
            duration: 280,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          },
        );
      }
    }
  }, [chess, fen, lastMoveUci, lastParsed, orientation]);

  const highlightSet = useMemo(() => new Set(highlightedSquares), [highlightedSquares]);

  const footprintMap = useMemo(() => {
    const map = new Map<string, number>();
    if (stepFootprints && stepFootprints.length > 0) {
      stepFootprints.forEach((sq, idx) => {
        if (isValidSquareName(sq) && !map.has(sq)) {
          map.set(sq, idx);
        }
      });
    }
    return map;
  }, [stepFootprints]);

  const stepFootprintsKey = useMemo(
    () => (stepFootprints && stepFootprints.length > 0 ? stepFootprints.join(',') : ''),
    [stepFootprints],
  );

  const orderedFiles = orientation === 'white' ? FILES : [...FILES].reverse();
  const orderedRanks = orientation === 'white' ? RANKS : [...RANKS].reverse();

  const executeMoveWithSound = (
    from: Square,
    to: Square,
    promoPiece?: PieceSymbol,
    mode: 'primary' | 'alt' = 'primary',
  ) => {
    const sourceChess = mode === 'alt' && altChess ? altChess : chess;
    const handler = mode === 'alt' ? onAttemptAlternateMove : onAttemptMove;
    if (!handler) return;
    const isCapture = Boolean(sourceChess.get(to));
    const clone = new Chess(sourceChess.fen());
    try {
      const m = clone.move({ from, to, promotion: promoPiece });
      if (m) {
        if (clone.inCheck()) playMoveSound('check');
        else if (promoPiece) playMoveSound('promote');
        else if (m.flags.includes('k') || m.flags.includes('q')) playMoveSound('castle');
        else if (isCapture || m.flags.includes('e')) playMoveSound('capture');
        else playMoveSound('move');
      }
    } catch {
      // Ignore audio check
    }
    handler(from, to, promoPiece);
  };

  const tryMove = (
    from: Square,
    to: Square,
    explicitPromotion?: PieceSymbol,
    mode: 'primary' | 'alt' = 'primary',
  ) => {
    const sourceChess = mode === 'alt' && altChess ? altChess : chess;
    const handler = mode === 'alt' ? onAttemptAlternateMove : onAttemptMove;
    if (!handler) return;
    const movingPiece = sourceChess.get(from);
    const isPromotion =
      movingPiece?.type === 'p' &&
      ((movingPiece.color === 'w' && to[1] === '8') ||
        (movingPiece.color === 'b' && to[1] === '1'));

    if (isPromotion && enablePromotionPicker && !explicitPromotion) {
      const testClone = new Chess(sourceChess.fen());
      try {
        const legal = testClone.move({ from, to, promotion: 'q' });
        if (legal) {
          setPendingPromotion({ from, to, color: movingPiece.color, mode });
          return;
        }
      } catch {
        // Fall through if illegal
      }
    }

    executeMoveWithSound(from, to, isPromotion ? (explicitPromotion ?? 'q') : undefined, mode);
  };
  tryMoveRef.current = (from: Square, to: Square) => tryMove(from, to, undefined, 'primary');

  // 60fps Pointer-Event Piece Dragging (Mouse + Mobile Touch) matching Chess.com
  useEffect(() => {
    if (!pointerSessionActive) return;

    const handleWindowPointerMove = (ev: PointerEvent) => {
      const session = pointerSessionRef.current;
      if (!session || ev.pointerId !== session.pointerId) return;
      const dist = Math.hypot(
        ev.clientX - session.startClientX,
        ev.clientY - session.startClientY,
      );
      if (!session.dragging && dist < 5) return;
      session.dragging = true;
      const el = boardContainerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const xPx = Math.max(0, Math.min(rect.width, ev.clientX - rect.left));
      const yPx = Math.max(0, Math.min(rect.height, ev.clientY - rect.top));
      const hoverSq = resolveSquareFromClientPoint(ev.clientX, ev.clientY);
      setActivePieceDrag({
        from: session.from,
        color: session.color,
        type: session.type,
        mode: session.mode,
        xPx,
        yPx,
        hoverSq,
      });
    };

    const finishPointerSession = (ev: PointerEvent, cancelled: boolean) => {
      const session = pointerSessionRef.current;
      if (!session || ev.pointerId !== session.pointerId) return;
      pointerSessionRef.current = null;
      setPointerSessionActive(false);
      setActivePieceDrag(null);
      setDragFrom(null);

      if (!session.dragging) {
        justPointerSelectedRef.current = {
          sq: session.from,
          wasAlreadySelected: session.wasAlreadySelected,
        };
        return;
      }

      suppressClickAfterDragRef.current = true;
      window.setTimeout(() => {
        suppressClickAfterDragRef.current = false;
      }, 40);

      if (cancelled) return;
      const toSq = resolveSquareFromClientPoint(ev.clientX, ev.clientY);
      if (!toSq || toSq === session.from) return;

      if (session.mode === 'premove') {
        const targets = getPremoveTargetsFromSquare(fen, session.from, resolvedPlayerColor);
        if (targets.has(toSq)) {
          const effectiveTo = normalizePremoveTargetSquare(
            fen,
            resolvedPlayerColor,
            session.from,
            toSq,
          );
          setQueuedPremove({ from: session.from, to: effectiveTo });
          setPremoveSelectedSquare(null);
          playMoveSound('move');
        }
        return;
      }

      const sourceChess = session.mode === 'alt' && altChess ? altChess : chess;
      const targets = getLegalTargetsFromSquare(sourceChess, session.from);
      if (
        targets.emptyTargets.has(toSq) ||
        targets.captureTargets.has(toSq) ||
        targets.castleRookTargets.has(toSq)
      ) {
        const effectiveTo = normalizeCastleTargetSquare(sourceChess, session.from, toSq);
        tryMove(session.from, effectiveTo, undefined, session.mode);
        setSelectedSquare(null);
      }
    };

    const handleWindowPointerUp = (ev: PointerEvent) => finishPointerSession(ev, false);
    const handleWindowPointerCancel = (ev: PointerEvent) => finishPointerSession(ev, true);

    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerCancel);
    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerCancel);
    };
  }, [
    altChess,
    chess,
    fen,
    pointerSessionActive,
    resolveSquareFromClientPoint,
    resolvedPlayerColor,
  ]);

  // Automatic premove execution when player's turn arrives
  useEffect(() => {
    if (!interactive || !isPlayerTurn || !queuedPremove) return;

    const pm = queuedPremove;
    const capturedFen = fen;
    setQueuedPremove(null);
    setPremoveSelectedSquare(null);

    try {
      const freshChess = new Chess(capturedFen);
      const effectiveTo = normalizeCastleTargetSquare(freshChess, pm.from, pm.to);
      const movingPiece = freshChess.get(pm.from);
      if (!movingPiece || movingPiece.color !== freshChess.turn()) return;

      const isPromo =
        movingPiece.type === 'p' &&
        ((movingPiece.color === 'w' && effectiveTo[1] === '8') ||
          (movingPiece.color === 'b' && effectiveTo[1] === '1'));

      const legalMove = freshChess.move({
        from: pm.from,
        to: effectiveTo,
        promotion: isPromo ? 'q' : undefined,
      });

      if (legalMove) {
        if (premoveExecTimerRef.current !== null) {
          window.clearTimeout(premoveExecTimerRef.current);
        }
        premoveExecTimerRef.current = window.setTimeout(() => {
          premoveExecTimerRef.current = null;
          if (fenRef.current === capturedFen && interactiveRef.current) {
            tryMoveRef.current(pm.from, effectiveTo);
          }
        }, 55);
      }
    } catch {
      // Illegal premove in new position: silently cancel
    }
  }, [fen, interactive, isPlayerTurn, queuedPremove]);

  useEffect(() => {
    setUserArrows([]);
    setUserMarkedSquares({});
    setRightDragPreview(null);
    setPendingPromotion(null);
    setSelectedSquare(null);
    setActivePieceDrag(null);
    setPointerSessionActive(false);
    pointerSessionRef.current = null;
    justPointerSelectedRef.current = null;
    rightDragFromRef.current = null;
  }, [fen, alternateOriginFen]);

  const handleSquareClick = (sq: Square) => {
    if (suppressClickAfterDragRef.current) {
      suppressClickAfterDragRef.current = false;
      return;
    }
    const pointerTapInfo = justPointerSelectedRef.current;
    justPointerSelectedRef.current = null;

    if (userArrows.length > 0 || Object.keys(userMarkedSquares).length > 0) {
      setUserArrows([]);
      setUserMarkedSquares({});
    }
    if (onRawSquareClick) {
      onRawSquareClick(sq);
      if (!onAttemptMove && !onAttemptAlternateMove) return;
    }
    const piece = chess.get(sq);

    if (canPremove) {
      if (pointerTapInfo && pointerTapInfo.sq === sq) {
        if (pointerTapInfo.wasAlreadySelected) {
          setPremoveSelectedSquare(null);
        }
        return;
      }
      if (premoveSelectedSquare) {
        if (premoveSelectedSquare === sq) {
          setPremoveSelectedSquare(null);
          return;
        }
        if (premoveTargets.has(sq)) {
          const effectiveTo = normalizePremoveTargetSquare(
            fen,
            resolvedPlayerColor,
            premoveSelectedSquare,
            sq,
          );
          setQueuedPremove({ from: premoveSelectedSquare, to: effectiveTo });
          setPremoveSelectedSquare(null);
          playMoveSound('move');
          return;
        }
        if (piece && piece.color === resolvedPlayerColor) {
          setPremoveSelectedSquare(sq);
          setQueuedPremove(null);
          return;
        }
        setPremoveSelectedSquare(null);
        setQueuedPremove(null);
        return;
      }

      if (piece && piece.color === resolvedPlayerColor) {
        setPremoveSelectedSquare(sq);
        setQueuedPremove(null);
      } else {
        setQueuedPremove(null);
      }
      return;
    }

    if (!interactive) return;
    if (selectedSquare) {
      if (selectedSquare === sq) {
        if (!pointerTapInfo || pointerTapInfo.wasAlreadySelected) {
          setSelectedSquare(null);
        }
        return;
      }
      if (emptyTargets.has(sq) || captureTargets.has(sq) || castleRookTargets.has(sq)) {
        const sourceChess = selectedOriginMode === 'alt' && altChess ? altChess : chess;
        const effectiveTo = normalizeCastleTargetSquare(sourceChess, selectedSquare, sq);
        tryMove(selectedSquare, effectiveTo, undefined, selectedOriginMode);
        setSelectedSquare(null);
        return;
      }
    }
    if (piece && piece.color === chess.turn()) {
      setSelectedOriginMode('primary');
      setSelectedSquare(sq);
    } else if (isAltMovableSquare(sq)) {
      setSelectedOriginMode('alt');
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  };

  // Persistent zero-re-render golden directional motion trail SVG beam (imperatively driven via Web Animations)
  const renderMotionTrailOverlay = () => {
    const gradId = trailGradIdRef.current;
    return (
      <svg
        ref={trailSvgRef}
        viewBox="0 0 800 800"
        style={{ opacity: 0 }}
        className="pointer-events-none absolute inset-0 z-[15] h-full w-full will-change-[opacity]"
      >
        <defs>
          <linearGradient
            ref={trailGradRef}
            id={gradId}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="0"
            x2="100"
            y2="100"
          >
            <stop offset="0%" stopColor="#FFE27A" stopOpacity="0.06" />
            <stop offset="65%" stopColor="#F5C542" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#FFF0A8" stopOpacity="0.88" />
          </linearGradient>
        </defs>
        <polygon ref={trailPolyRef} points="0,0 0,0 0,0" fill={`url(#${gradId})`} />
        <circle ref={trailCircleRef} cx="-100" cy="-100" r="28" fill="rgba(255, 226, 122, 0.34)" />
      </svg>
    );
  };

  // Chess.com multi-arrow overlay supporting both 90° L-shaped Knight arrows and straight rays
  const renderArrowOverlay = () => {
    const combined: BoardArrowAnnotation[] = [...arrows];
    if (arrowParsed && isValidSquareName(arrowParsed.from) && isValidSquareName(arrowParsed.to)) {
      const legacyExists = combined.some(
        (a) => a.from === arrowParsed.from && a.to === arrowParsed.to,
      );
      if (!legacyExists) {
        combined.push({
          from: arrowParsed.from,
          to: arrowParsed.to,
          color: 'orange',
          isKnightL: isKnightJumpGeometry(arrowParsed.from, arrowParsed.to),
        });
      }
    }
    for (const ua of userArrows) {
      const existingIdx = combined.findIndex((a) => a.from === ua.from && a.to === ua.to);
      if (existingIdx >= 0) {
        combined[existingIdx] = ua;
      } else {
        combined.push(ua);
      }
    }

    const previewArrow: BoardArrowAnnotation | null =
      rightDragPreview && rightDragPreview.from !== rightDragPreview.to
        ? {
            from: rightDragPreview.from,
            to: rightDragPreview.to,
            color: rightDragPreview.color,
            isKnightL: isKnightJumpGeometry(rightDragPreview.from, rightDragPreview.to),
            opacity: 0.5,
          }
        : null;

    if (combined.length === 0 && !previewArrow) return null;

    const renderSingleArrow = (arrow: BoardArrowAnnotation, idx: number) => {
      if (!isValidSquareName(arrow.from) || !isValidSquareName(arrow.to)) return null;
      if (arrow.from === arrow.to) return null;

      const start = squareToGrid(arrow.from, orientation);
      const end = squareToGrid(arrow.to, orientation);
      const sx = start.col * 100 + 50;
      const sy = start.row * 100 + 50;
      const x2 = end.col * 100 + 50;
      const y2 = end.row * 100 + 50;

      const dCol = end.col - start.col;
      const dRow = end.row - start.row;
      const fillHex = ARROW_COLOR_HEX[arrow.color ?? 'orange'] ?? '#FFA800';
      const opacity = arrow.opacity ?? 0.8;
      const isKnightL =
        (arrow.isKnightL ?? isKnightJumpGeometry(arrow.from, arrow.to)) &&
        Math.abs(dCol) * Math.abs(dRow) === 2;

      if (isKnightL) {
        // Chess.com L-arrow rule: travel 2 squares along major axis first, then turn 90° onto 1-square axis
        const ex = Math.abs(dRow) === 2 ? sx : x2;
        const ey = Math.abs(dRow) === 2 ? y2 : sy;

        const u1x = (ex - sx) / 200;
        const u1y = (ey - sy) / 200;
        const u2x = (x2 - ex) / 100;
        const u2y = (y2 - ey) / 100;

        const startOffset = 26;
        const tipOffset = 4;
        const x1 = sx + u1x * startOffset;
        const y1 = sy + u1y * startOffset;
        const tx = x2 - u2x * tipOffset;
        const ty = y2 - u2y * tipOffset;

        const s = 10.5;
        const headHalf = 26.5;
        const headLen = 37;
        const bx = tx - u2x * headLen;
        const by = ty - u2y * headLen;

        const lPolygonPoints = [
          `${(x1 + s * u2x).toFixed(2)},${(y1 + s * u2y).toFixed(2)}`,
          `${(ex - s * u1x + s * u2x).toFixed(2)},${(ey - s * u1y + s * u2y).toFixed(2)}`,
          `${(bx - s * u1x).toFixed(2)},${(by - s * u1y).toFixed(2)}`,
          `${(bx - headHalf * u1x).toFixed(2)},${(by - headHalf * u1y).toFixed(2)}`,
          `${tx.toFixed(2)},${ty.toFixed(2)}`,
          `${(bx + headHalf * u1x).toFixed(2)},${(by + headHalf * u1y).toFixed(2)}`,
          `${(bx + s * u1x).toFixed(2)},${(by + s * u1y).toFixed(2)}`,
          `${(ex + s * u1x - s * u2x).toFixed(2)},${(ey + s * u1y - s * u2y).toFixed(2)}`,
          `${(x1 - s * u2x).toFixed(2)},${(y1 - s * u2y).toFixed(2)}`,
        ].join(' ');

        return (
          <g key={`arr-l-${arrow.from}-${arrow.to}-${idx}`} opacity={opacity}>
            <polygon points={lPolygonPoints} fill={fillHex} />
          </g>
        );
      }

      const dx = x2 - sx;
      const dy = y2 - sy;
      const dist = Math.hypot(dx, dy);
      if (dist < 1) return null;

      const ux = dx / dist;
      const uy = dy / dist;
      const px = -uy;
      const py = ux;

      const startOffset = Math.min(24, dist * 0.24);
      const tipOffset = 4;
      const x1 = sx + ux * startOffset;
      const y1 = sy + uy * startOffset;
      const tx = x2 - ux * tipOffset;
      const ty = y2 - uy * tipOffset;

      const shaftHalf = 10.5;
      const headHalf = 26.5;
      const headLen = Math.min(40, Math.max(24, dist * 0.42));

      const bx = tx - ux * headLen;
      const by = ty - uy * headLen;

      const polygonPoints = [
        `${(x1 + px * shaftHalf).toFixed(2)},${(y1 + py * shaftHalf).toFixed(2)}`,
        `${(bx + px * shaftHalf).toFixed(2)},${(by + py * shaftHalf).toFixed(2)}`,
        `${(bx + px * headHalf).toFixed(2)},${(by + py * headHalf).toFixed(2)}`,
        `${tx.toFixed(2)},${ty.toFixed(2)}`,
        `${(bx - px * headHalf).toFixed(2)},${(by - py * headHalf).toFixed(2)}`,
        `${(bx - px * shaftHalf).toFixed(2)},${(by - py * shaftHalf).toFixed(2)}`,
        `${(x1 - px * shaftHalf).toFixed(2)},${(y1 - py * shaftHalf).toFixed(2)}`,
      ].join(' ');

      return (
        <g key={`arr-s-${arrow.from}-${arrow.to}-${idx}`} opacity={opacity}>
          <polygon points={polygonPoints} fill={fillHex} />
        </g>
      );
    };

    return (
      <svg
        viewBox="0 0 800 800"
        className="pointer-events-none absolute inset-0 z-20 h-full w-full"
      >
        {combined.map((arrow, idx) => renderSingleArrow(arrow, idx))}
        {previewArrow && renderSingleArrow(previewArrow, -1)}
      </svg>
    );
  };

  // Board-level Chess.com multi-beat solved overlays (floating top pill, flying +XP coin, checkmate king badges)
  const renderSolvedCelebrationOverlay = () => {
    if (!solvedCelebration) return null;

    const targetPos = isValidSquareName(solvedCelebration.targetSquare)
      ? squareToGrid(solvedCelebration.targetSquare, orientation)
      : null;

    const winnerPos =
      solvedCelebration.isCheckmate && isValidSquareName(solvedCelebration.winnerKingSquare)
        ? squareToGrid(solvedCelebration.winnerKingSquare, orientation)
        : null;

    const loserPos =
      solvedCelebration.isCheckmate && isValidSquareName(solvedCelebration.loserKingSquare)
        ? squareToGrid(solvedCelebration.loserKingSquare, orientation)
        : null;

    const celebrationKey = `${solvedCelebration.targetSquare}-${solvedCelebration.xpGain ?? 0}-${solvedCelebration.labelVi ?? ''}-${solvedCelebration.badgeKind ?? 'check'}`;
    const kind = solvedCelebration.badgeKind ?? 'check';
    const pillTone =
      kind === 'brilliant'
        ? 'border-[#1BACA6] bg-[#102C2B]/95 text-[#A5FBF6] shadow-[0_6px_22px_rgba(0,0,0,0.55),0_0_22px_rgba(27,172,166,0.6)]'
        : kind === 'blunder'
          ? 'border-[#FA412D]/90 bg-[#2E1411]/95 text-[#FFD2CC] shadow-[0_6px_22px_rgba(0,0,0,0.55),0_0_18px_rgba(250,65,45,0.45)]'
          : kind === 'mistake'
            ? 'border-[#FFA459]/90 bg-[#2E2012]/95 text-[#FFE4C9] shadow-[0_6px_22px_rgba(0,0,0,0.55),0_0_18px_rgba(255,164,89,0.4)]'
            : 'border-[#81B64C]/85 bg-[#1B2B17]/95 text-[#E2FBC4] shadow-[0_6px_22px_rgba(0,0,0,0.55),0_0_20px_rgba(129,182,76,0.5)]';
    const iconBg =
      kind === 'brilliant'
        ? 'bg-[#1BACA6]'
        : kind === 'blunder'
          ? 'bg-[#FA412D]'
          : kind === 'mistake'
            ? 'bg-[#E58F2A]'
            : 'bg-[#81B64C]';

    return (
      <div
        key={celebrationKey}
        className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
      >
        {/* Top floating status pill */}
        <div className="absolute left-1/2 top-3 -translate-x-1/2">
          <div className={`animate-ct-badge-pop inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs sm:text-sm font-extrabold ${pillTone}`}>
            <span className={`flex h-4 min-w-4 px-0.5 items-center justify-center rounded-full text-[10px] font-black text-white ${iconBg}`}>
              {kind === 'brilliant' ? (
                '!!'
              ) : kind === 'blunder' ? (
                '??'
              ) : kind === 'mistake' ? (
                '?'
              ) : (
                <Check className="h-3 w-3" strokeWidth={3.2} />
              )}
            </span>
            <span>{solvedCelebration.labelVi ?? 'Chuẩn xác!'}</span>
          </div>
        </div>

        {/* Golden #F0B323 coin (+XP) popping at targetSquare after 420ms and flying up-right */}
        {targetPos && typeof solvedCelebration.xpGain === 'number' && solvedCelebration.xpGain > 0 && (
          <div
            className="animate-ct-coin-pop-fly absolute z-40 flex items-center gap-1 whitespace-nowrap rounded-full border-2 border-[#FFF3C4] bg-gradient-to-br from-[#FFE07D] via-[#F0B323] to-[#C8870A] px-2.5 py-0.5 font-mono text-xs sm:text-sm font-black text-[#2A1B00] shadow-[0_0_18px_rgba(240,179,35,0.85)]"
            style={{
              left: `${Math.min(88, Math.max(12, (targetPos.col + 0.5) * 12.5))}%`,
              top: `${Math.min(88, Math.max(12, (targetPos.row + 0.35) * 12.5))}%`,
              animationDelay: '420ms',
            }}
          >
            <GameIcon name="sparkles" className="h-3.5 w-3.5 text-[#5A3900]" />
            <span>+{solvedCelebration.xpGain}</span>
          </div>
        )}

        {/* Checkmate: Winner King golden badge */}
        {winnerPos && (
          <div
            className="absolute z-40 -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${Math.min(84, Math.max(16, (winnerPos.col + 0.5) * 12.5))}%`,
              top: `${Math.max(7, winnerPos.row * 12.5 + 1.5)}%`,
            }}
          >
            <div className="animate-ct-badge-pop inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[#FFF2B2] bg-gradient-to-r from-[#F0B323] to-[#D9910B] px-2.5 py-0.5 text-[11px] font-extrabold text-[#231700] shadow-[0_4px_14px_rgba(0,0,0,0.55)]">
              <GameIcon name="crown" className="h-3 w-3 text-[#231700]" />
              <span>Chiến thắng</span>
            </div>
          </div>
        )}

        {/* Checkmate: Loser King crimson badge */}
        {loserPos && (
          <div
            className="absolute z-40 -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${Math.min(84, Math.max(16, (loserPos.col + 0.5) * 12.5))}%`,
              top: `${Math.max(7, loserPos.row * 12.5 + 1.5)}%`,
            }}
          >
            <div
              className="animate-ct-badge-pop inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[#FCA5A5] bg-[#DC2626] px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-[0_4px_14px_rgba(0,0,0,0.6)]"
              style={{ animationDelay: '120ms' }}
            >
              <span>Chiếu hết!</span>
            </div>
          </div>
        )}
      </div>
    );
  };

  // Resolve board container sizing class (full viewport sizing by default; honors explicit non-legacy sizeClassName or useViewportSizing={false})
  const isLegacyCap = !sizeClassName || /max-w-\[56[04]px\]/.test(sizeClassName);
  const resolvedSizeClass =
    useViewportSizing !== false && isLegacyCap
      ? 'chess-board-box'
      : sizeClassName ?? 'w-full max-w-[560px]';

  return (
    <div
      ref={boardContainerRef}
      onContextMenu={(e) => {
        e.preventDefault();
        if (!rightDragFromRef.current && (queuedPremove || premoveSelectedSquare)) {
          setQueuedPremove(null);
          setPremoveSelectedSquare(null);
        }
      }}
      className={`relative aspect-square select-none touch-manipulation overflow-hidden rounded-[4px] shadow-[0_10px_28px_rgba(0,0,0,0.48)] ${resolvedSizeClass} ${className}`}
    >
      <div className="grid h-full w-full grid-cols-8 grid-rows-8">
        {orderedRanks.map((rank, rIdx) =>
          orderedFiles.map((file, fIdx) => {
            const sq = `${file}${rank}` as Square;
            const fileOriginalIdx = FILES.indexOf(file);
            const rankOriginalIdx = Number(rank);
            const isLight = (fileOriginalIdx + rankOriginalIdx) % 2 === 0;
            const piece = chess.get(sq);
            const isSelected = selectedSquare === sq;
            const isPremoveSelected = canPremove && premoveSelectedSquare === sq;
            const isPremoveQueuedSq = queuedPremove?.from === sq || queuedPremove?.to === sq;
            const isLast = lastParsed?.from === sq || lastParsed?.to === sq;
            const isHighlighted = highlightSet.has(sq);
            const isHintPieceSq = hintPieceSquare === sq;
            const footprintIdx = footprintMap.get(sq);
            const isEmptyTarget = emptyTargets.has(sq);
            const isCaptureTarget = captureTargets.has(sq);
            const isCastleRookTarget = castleRookTargets.has(sq);
            const isPremoveTarget = canPremove && premoveTargets.has(sq);
            const isKingChecked = checkedKingSq === sq;
            const isCrownedKing = crownedKingSq === sq;
            const isSolvedTarget = solvedCelebration?.targetSquare === sq;
            const showRewardHere = moveRewardPopup?.square === sq;

            const userMarkColor = userMarkedSquares[sq];
            const badgePosClass = `${rIdx === 0 ? 'top-0.5' : '-top-1.5'} ${fIdx === 7 ? 'right-0.5' : '-right-1.5'}`;

            let bgHex = isLight ? theme.lightHex : theme.darkHex;
            if (isLast) {
              bgHex = isLight ? theme.lastLightHex : theme.lastDarkHex;
            }
            if (isSelected) {
              bgHex = theme.selectedHex;
            }
            if (isPremoveSelected) {
              bgHex = isLight ? '#F49A8E' : '#DE6E63';
            }
            if (isPremoveQueuedSq) {
              bgHex = isLight ? '#F2796B' : '#D95448';
            }

            return (
              <div
                key={sq}
                role="button"
                tabIndex={-1}
                aria-label={`Ô ${sq}`}
                data-square={sq}
                data-premove={isPremoveQueuedSq ? 'true' : undefined}
                data-user-mark={userMarkColor}
                style={{ backgroundColor: bgHex }}
                onClick={(e) => {
                  if (e.ctrlKey && e.button === 0) return;
                  handleSquareClick(sq);
                }}
                onPointerDown={(e) => {
                  if (!e.isPrimary || e.button !== 0 || (e.ctrlKey && !selectedSquare)) return;
                  // If tapping a valid target square of an already-selected piece, let onClick execute the move!
                  if (
                    canPremove &&
                    premoveSelectedSquare &&
                    premoveSelectedSquare !== sq &&
                    premoveTargets.has(sq)
                  ) {
                    return;
                  }
                  if (
                    !canPremove &&
                    selectedSquare &&
                    selectedSquare !== sq &&
                    (emptyTargets.has(sq) || captureTargets.has(sq) || castleRookTargets.has(sq))
                  ) {
                    return;
                  }

                  let dragMode: 'primary' | 'alt' | 'premove' | null = null;
                  if (canPremove && piece && piece.color === resolvedPlayerColor) {
                    dragMode = 'premove';
                  } else if (interactive && piece && piece.color === chess.turn()) {
                    dragMode = 'primary';
                  } else if (piece && isAltMovableSquare(sq)) {
                    dragMode = 'alt';
                  }
                  if (!dragMode || !piece) return;

                  if (e.pointerType === 'mouse') {
                    e.preventDefault();
                  }
                  if (userArrows.length > 0 || Object.keys(userMarkedSquares).length > 0) {
                    setUserArrows([]);
                    setUserMarkedSquares({});
                  }

                  const wasAlreadySelected =
                    dragMode === 'premove'
                      ? premoveSelectedSquare === sq
                      : selectedSquare === sq;

                  if (dragMode === 'premove') {
                    setPremoveSelectedSquare(sq);
                    setQueuedPremove(null);
                  } else {
                    setSelectedOriginMode(dragMode);
                    setSelectedSquare(sq);
                  }
                  setDragFrom(sq);
                  pointerSessionRef.current = {
                    pointerId: e.pointerId,
                    from: sq,
                    color: piece.color,
                    type: piece.type,
                    mode: dragMode,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    wasAlreadySelected,
                    dragging: false,
                  };
                  setPointerSessionActive(true);
                }}
                onMouseDown={(e) => {
                  const isMacCtrlRightClick = e.button === 0 && e.ctrlKey && !selectedSquare;
                  if (e.button === 0 && !isMacCtrlRightClick && rightDragFromRef.current) {
                    rightDragFromRef.current = null;
                    setRightDragPreview(null);
                    return;
                  }
                  if (e.button === 2 || isMacCtrlRightClick) {
                    e.preventDefault();
                    if (queuedPremove || premoveSelectedSquare) {
                      setQueuedPremove(null);
                      setPremoveSelectedSquare(null);
                      rightDragFromRef.current = null;
                      setRightDragPreview(null);
                      return;
                    }
                    if (selectedSquare !== null) {
                      setSelectedSquare(null);
                    }
                    const color = isMacCtrlRightClick ? 'orange' : resolveRightClickColor(e);
                    rightDragFromRef.current = sq;
                    rightDragColorRef.current = color;
                    setRightDragPreview({ from: sq, to: sq, color });
                  }
                }}
                onMouseEnter={(e) => {
                  if (rightDragFromRef.current) {
                    const fromSq = rightDragFromRef.current;
                    const hasMod = e.shiftKey || e.altKey || e.ctrlKey || e.metaKey;
                    const color = hasMod ? resolveRightClickColor(e) : rightDragColorRef.current;
                    setRightDragPreview((prev) =>
                      prev && prev.from === fromSq && prev.to === sq && prev.color === color
                        ? prev
                        : { from: fromSq, to: sq, color },
                    );
                  }
                }}
                onMouseUp={(e) => {
                  if ((e.button === 2 || (e.button === 0 && e.ctrlKey)) && rightDragFromRef.current) {
                    e.stopPropagation();
                    const fromSq = rightDragFromRef.current;
                    const hasMod = e.shiftKey || e.altKey || e.ctrlKey || e.metaKey;
                    const finalColor =
                      e.button === 0 && e.ctrlKey && !e.shiftKey && !e.altKey
                        ? 'orange'
                        : hasMod
                          ? resolveRightClickColor(e)
                          : rightDragColorRef.current;
                    rightDragFromRef.current = null;
                    setRightDragPreview(null);
                    commitRightClickAnnotation(fromSq, sq, finalColor);
                  }
                }}
                onDragOver={(e) => {
                  if (interactive || canPremove) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (canPremove && dragFrom && dragFrom !== sq) {
                    const targets = getPremoveTargetsFromSquare(fen, dragFrom, resolvedPlayerColor);
                    if (targets.has(sq)) {
                      const effectiveTo = normalizePremoveTargetSquare(
                        fen,
                        resolvedPlayerColor,
                        dragFrom,
                        sq,
                      );
                      setQueuedPremove({ from: dragFrom, to: effectiveTo });
                      playMoveSound('move');
                    }
                    setDragFrom(null);
                    setPremoveSelectedSquare(null);
                    return;
                  }
                  if (!interactive || !dragFrom || dragFrom === sq) {
                    setDragFrom(null);
                    return;
                  }
                  const dropMode: 'primary' | 'alt' = isAltMovableSquare(dragFrom)
                    ? 'alt'
                    : 'primary';
                  const dropChess = dropMode === 'alt' && altChess ? altChess : chess;
                  const targets = getLegalTargetsFromSquare(dropChess, dragFrom);
                  if (
                    targets.emptyTargets.has(sq) ||
                    targets.captureTargets.has(sq) ||
                    targets.castleRookTargets.has(sq)
                  ) {
                    const effectiveTo = normalizeCastleTargetSquare(dropChess, dragFrom, sq);
                    tryMove(dragFrom, effectiveTo, undefined, dropMode);
                  }
                  setDragFrom(null);
                  setSelectedSquare(null);
                }}
                className={`relative flex items-center justify-center transition-colors duration-75 ${
                  interactive || canPremove || Boolean(onRawSquareClick)
                    ? 'cursor-pointer'
                    : 'cursor-default'
                } ${
                  piece &&
                  ((interactive && (piece.color === chess.turn() || isAltMovableSquare(sq))) ||
                    (canPremove && piece.color === resolvedPlayerColor))
                    ? 'touch-none cursor-grab active:cursor-grabbing'
                    : ''
                }`}
              >
                {activePieceDrag?.hoverSq === sq && (
                  <div className="pointer-events-none absolute inset-0 z-[15] ring-[3px] ring-inset ring-white/65" />
                )}
                {userMarkColor && (
                  <div
                    className="pointer-events-none absolute inset-0 z-[4]"
                    style={{
                      backgroundColor: USER_MARK_HEX[userMarkColor],
                      opacity: isLight ? 0.64 : 0.7,
                    }}
                  />
                )}

                {isKingChecked && (
                  <div
                    className="pointer-events-none absolute inset-0 z-[5]"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(255,0,0,0.88) 0%, rgba(220,0,0,0.48) 45%, transparent 72%)',
                    }}
                  />
                )}

                {isHighlighted && (
                  <div className="pointer-events-none absolute inset-0.5 z-10 border-[3px] border-[#FFAA00] bg-[#FFAA00]/25" />
                )}

                {/* Hint Step 1: Vibrant pulsing focus ring highlighting the exact piece to move */}
                {isHintPieceSq && (
                  <div className="pointer-events-none absolute inset-0.5 z-[11] rounded-[4px] border-[3.5px] border-[#38BDF8] bg-[#38BDF8]/22 shadow-[inset_0_0_16px_rgba(56,189,248,0.55),0_0_12px_rgba(56,189,248,0.45)] animate-pulse" />
                )}

                {/* Sequential stepping footprint wave + numbered step dot */}
                {footprintIdx !== undefined && (
                  <div
                    key={`${stepFootprintsKey}-${sq}`}
                    className="pointer-events-none absolute inset-0 z-[12] flex items-center justify-center"
                  >
                    <div
                      className="animate-ct-footprint-step absolute inset-1 rounded-[4px] border-2 border-[#F0B323] bg-gradient-to-br from-[#F0B323]/40 to-[#81B64C]/45 shadow-[inset_0_0_12px_rgba(240,179,35,0.55)]"
                      style={{ animationDelay: `${footprintIdx * 75}ms` }}
                    />
                    <span
                      className="animate-ct-badge-pop relative z-10 flex h-5 w-5 items-center justify-center rounded-full border border-[#FFF3C4]/80 bg-[#1B2B17]/85 font-mono text-[10px] font-black text-[#F5C563] shadow-sm"
                      style={{ animationDelay: `${footprintIdx * 75}ms` }}
                    >
                      {footprintIdx + 1}
                    </span>
                  </div>
                )}

                {/* Solved target square emerald highlight ring */}
                {isSolvedTarget && (
                  <div className="pointer-events-none absolute inset-0.5 z-[14] rounded-[3px] border-[3px] border-[#81B64C] bg-[#81B64C]/25 shadow-[inset_0_0_16px_rgba(129,182,76,0.45)]" />
                )}

                {fIdx === 0 && (
                  <span
                    className="chess-board-coord pointer-events-none absolute left-1.5 top-1 z-[6] select-none"
                    style={{ color: isLight ? theme.darkHex : theme.lightHex }}
                  >
                    {rank}
                  </span>
                )}
                {rIdx === 7 && (
                  <span
                    className="chess-board-coord pointer-events-none absolute bottom-1 right-1.5 z-[6] select-none"
                    style={{ color: isLight ? theme.darkHex : theme.lightHex }}
                  >
                    {file}
                  </span>
                )}

                {piece && !hidePieces && (
                  <div
                    ref={(el) => {
                      pieceRefs.current[sq] = el;
                    }}
                    draggable={false}
                    className={`relative z-10 flex h-full w-full items-center justify-center will-change-transform transition-opacity duration-75 ${
                      activePieceDrag?.from === sq ? 'opacity-30' : 'opacity-100'
                    }`}
                  >
                    <ChessPieceSvg color={piece.color} type={piece.type} />
                  </div>
                )}

                {/* Bouncy circular move-quality / solved badge anchored top-right of targetSquare */}
                {isSolvedTarget && (
                  <div
                    className={`animate-ct-badge-pop pointer-events-none absolute ${badgePosClass} z-30 flex items-center justify-center drop-shadow-[0_3px_6px_rgba(0,0,0,0.45)]`}
                  >
                    <MoveQualityIcon
                      quality={
                        solvedCelebration?.badgeKind === 'brilliant'
                          ? 'brilliant'
                          : solvedCelebration?.badgeKind === 'tricky'
                            ? 'tricky'
                            : solvedCelebration?.badgeKind === 'blunder'
                              ? 'blunder'
                              : solvedCelebration?.badgeKind === 'mistake'
                                ? 'mistake'
                                : 'good'
                      }
                      className="h-[22px] w-[22px] sm:h-[26px] sm:w-[26px]"
                    />
                  </div>
                )}

                {/* Authentic Chess.com Game Review On-Board Move Quality Badge */}
                {moveQualityBadge && moveQualityBadge.square === sq && !isSolvedTarget && (
                  <div
                    key={`mq-${moveQualityBadge.square}-${moveQualityBadge.quality}-${lastMoveUci ?? ''}`}
                    className={`pointer-events-none absolute ${badgePosClass} z-30 flex items-center justify-center drop-shadow-[0_3px_6px_rgba(0,0,0,0.48)] animate-ct-badge-pop`}
                  >
                    <MoveQualityIcon
                      quality={moveQualityBadge.quality}
                      className="h-[22px] w-[22px] sm:h-[26px] sm:w-[26px]"
                    />
                  </div>
                )}

                {/* Checkmate Mated King Crimson '#' Badge */}
                {moveQualityBadge?.isCheckmate &&
                  moveQualityBadge.matedKingSquare === sq &&
                  !isSolvedTarget && (
                    <div
                      key={`mate-loser-${sq}-${lastMoveUci ?? ''}`}
                      className={`pointer-events-none absolute ${badgePosClass} z-30 flex items-center justify-center drop-shadow-[0_3px_6px_rgba(0,0,0,0.48)] animate-ct-badge-pop`}
                    >
                      <MoveQualityIcon
                        quality="checkmate"
                        className="h-[22px] w-[22px] sm:h-[26px] sm:w-[26px]"
                      />
                    </div>
                  )}

                {/* Checkmate Winner King Golden Crown Badge */}
                {moveQualityBadge?.isCheckmate &&
                  moveQualityBadge.winnerKingSquare === sq &&
                  moveQualityBadge.square !== sq &&
                  !isSolvedTarget && (
                    <div
                      key={`mate-winner-${sq}-${lastMoveUci ?? ''}`}
                      className={`pointer-events-none absolute ${badgePosClass} z-30 flex items-center justify-center drop-shadow-[0_3px_6px_rgba(0,0,0,0.48)] animate-ct-badge-pop`}
                    >
                      <MoveQualityIcon
                        quality="winner"
                        className="h-[22px] w-[22px] sm:h-[26px] sm:w-[26px]"
                      />
                    </div>
                  )}

                {/* King Crown Victory Badge (preserved backward-compatible prop) */}
                {isCrownedKing &&
                  !isSolvedTarget &&
                  !(moveQualityBadge?.isCheckmate && moveQualityBadge.winnerKingSquare === sq) && (
                    <div
                      className={`animate-ct-badge-pop pointer-events-none absolute ${badgePosClass} z-30 flex items-center justify-center drop-shadow-[0_3px_6px_rgba(0,0,0,0.45)]`}
                    >
                      <MoveQualityIcon
                        quality="winner"
                        className="h-[22px] w-[22px] sm:h-[26px] sm:w-[26px]"
                      />
                    </div>
                  )}

                {/* +XP Floating Popup (preserved backward-compatible prop) */}
                {showRewardHere && moveRewardPopup && (
                  <div className="animate-float-xp pointer-events-none absolute left-1/2 top-0 z-40 flex flex-col items-center whitespace-nowrap">
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-[#262421] shadow-md">
                      {moveRewardPopup.labelVi}
                    </span>
                    <span className="mt-0.5 font-mono text-sm font-black text-[#FFF7CC] drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]">
                      {moveRewardPopup.xpText}
                    </span>
                  </div>
                )}

                {isEmptyTarget && (
                  <div className="pointer-events-none absolute z-20 h-[30%] w-[30%] rounded-full bg-black/[0.16]" />
                )}
                {isCaptureTarget && (
                  <div className="pointer-events-none absolute z-20 h-[86%] w-[86%] rounded-full border-[5px] border-black/[0.16]" />
                )}
                {isCastleRookTarget && (
                  <div className="pointer-events-none absolute z-20 h-[86%] w-[86%] rounded-full border-[5px] border-black/[0.22] ring-2 ring-[#81B64C]/60" />
                )}
                {isPremoveTarget && (
                  <div className="pointer-events-none absolute z-20 h-[30%] w-[30%] rounded-full bg-[#EB4436]/35" />
                )}
              </div>
            );
          }),
        )}
      </div>

      {boardWatermark && (
        <div
          data-testid="chessboard-center-watermark"
          className="pointer-events-none absolute inset-0 z-[2] flex items-center justify-center select-none"
        >
          {boardWatermark}
        </div>
      )}

      {queuedPremove && (
        <div className="pointer-events-none absolute bottom-2 left-2 z-[25] inline-flex items-center gap-1.5 rounded-full border border-[#F2796B]/70 bg-[#3B1210]/92 px-2.5 py-1 text-[11px] font-bold text-[#FFD8D3] shadow-[0_4px_14px_rgba(0,0,0,0.55)] backdrop-blur-[2px]">
          <GameIcon name="power-lightning" className="h-3.5 w-3.5 text-[#F5C563]" />
          <span>Nước đặt trước: {queuedPremove.from} → {queuedPremove.to} · Chuột phải / Esc hủy</span>
        </div>
      )}

      {renderMotionTrailOverlay()}
      {renderArrowOverlay()}
      {renderSolvedCelebrationOverlay()}

      {activePieceDrag && !hidePieces && (
        <div
          data-testid="dragging-piece-ghost"
          className="pointer-events-none absolute z-40 flex h-[12.5%] w-[12.5%] -translate-x-1/2 -translate-y-1/2 scale-[1.12] items-center justify-center drop-shadow-[0_10px_18px_rgba(0,0,0,0.55)] will-change-transform"
          style={{
            left: `${activePieceDrag.xPx}px`,
            top: `${activePieceDrag.yPx}px`,
          }}
        >
          <ChessPieceSvg color={activePieceDrag.color} type={activePieceDrag.type} />
        </div>
      )}

      {/* Chess.com-style 4-piece Promotion Picker Overlay (Hậu / Mã / Xe / Tượng) */}
      {pendingPromotion && (
        <div
          data-testid="promotion-picker-overlay"
          onClick={() => setPendingPromotion(null)}
          className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-ct-badge-pop rounded-2xl border-2 border-[#F5C563]/70 bg-[#21201D]/95 p-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.75)]"
          >
            <p className="mb-2.5 text-center text-xs font-extrabold uppercase tracking-wide text-[#F5C563]">
              Chọn quân phong cấp ({pendingPromotion.to})
            </p>
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  { piece: 'q' as PieceSymbol, labelVi: 'Hậu' },
                  { piece: 'n' as PieceSymbol, labelVi: 'Mã' },
                  { piece: 'r' as PieceSymbol, labelVi: 'Xe' },
                  { piece: 'b' as PieceSymbol, labelVi: 'Tượng' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.piece}
                  type="button"
                  data-testid={`promote-option-${opt.piece}`}
                  onClick={() => {
                    const pending = pendingPromotion;
                    setPendingPromotion(null);
                    executeMoveWithSound(
                      pending.from,
                      pending.to,
                      opt.piece,
                      pending.mode ?? 'primary',
                    );
                  }}
                  className="flex flex-col items-center gap-1 rounded-xl border border-[#3B3936] bg-[#2D2B28] px-3 py-2 transition hover:-translate-y-0.5 hover:border-[#81B64C] hover:bg-[#383632]"
                >
                  <div className="h-11 w-11 sm:h-12 sm:w-12">
                    <ChessPieceSvg color={pendingPromotion.color} type={opt.piece} />
                  </div>
                  <span className="text-[11px] font-bold text-[#EBEBEB]">{opt.labelVi}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Center Celebration Overlay ("You Completed Level X!") + 18 CSS confetti particles */}
      {levelCompleteBanner && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center overflow-hidden bg-black/55 backdrop-blur-[2px]">
          {/* 18 lightweight CSS confetti particles */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {CONFETTI_PARTICLES.map((p) => (
              <span
                key={p.id}
                className="animate-ct-confetti-fall absolute top-0"
                style={
                  {
                    left: `${p.leftPct}%`,
                    width: `${p.width}px`,
                    height: `${p.height}px`,
                    backgroundColor: p.color,
                    borderRadius: p.rounded,
                    animationDelay: `${p.delaySec}s`,
                    animationDuration: `${p.durationSec}s`,
                    '--confetti-drift': `${p.driftPx}px`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>

          <div className="animate-ct-badge-pop relative z-10 flex flex-col items-center px-6 text-center">
            <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-[#F5C563] bg-gradient-to-br from-[#B87D3B] to-[#7D4F1E] shadow-[0_8px_0_#4E2F0E,0_14px_28px_rgba(0,0,0,0.65)] rotate-3">
              {levelCompleteBanner.badgeNumber ? (
                <span className="font-mono text-3xl font-black text-white drop-shadow">
                  {levelCompleteBanner.badgeNumber}
                </span>
              ) : (
                <GameIcon name="trophy-cup" className="h-10 w-10 text-[#FFF3C4] drop-shadow" />
              )}
              <span className="absolute -right-2 -top-2 h-3 w-3 rounded-full bg-[#F5C563]" />
              <span className="absolute -bottom-1 -left-2 h-2.5 w-2.5 rounded-full bg-[#81B64C]" />
            </div>

            <h3 className="mt-4 text-xl sm:text-2xl font-extrabold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
              {levelCompleteBanner.titleVi}
            </h3>

            {levelCompleteBanner.subtitleVi && (
              <p className="mt-1 max-w-[320px] text-xs sm:text-sm font-semibold text-[#E8E6E1] drop-shadow">
                {levelCompleteBanner.subtitleVi}
              </p>
            )}

            {typeof levelCompleteBanner.xpGain === 'number' && levelCompleteBanner.xpGain > 0 && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border-2 border-[#FFF3C4] bg-gradient-to-r from-[#FFE07D] via-[#F0B323] to-[#D9910B] px-3.5 py-1 font-mono text-sm font-black text-[#2A1B00] shadow-[0_4px_16px_rgba(240,179,35,0.55)]">
                <GameIcon name="sparkles" className="h-4 w-4 text-[#5A3900]" />
                <span>+{levelCompleteBanner.xpGain} XP</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
