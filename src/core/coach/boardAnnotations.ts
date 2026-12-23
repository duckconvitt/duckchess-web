import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type { BoardArrowAnnotation, MoveQuality } from '@/shared/types';
import {
  applyUciMove,
  FILES,
  getCompanionRookCastleMove,
  parseUciMove,
  PIECE_NAME_VI,
  PIECE_VALUE_CP,
} from '../chess/boardUtils';
import { seeGain } from '../engine/seeAndWinProb';

const CENTER_SQUARES = new Set<string>(['d4', 'e4', 'd5', 'e5']);

const KNIGHT_DELTAS: ReadonlyArray<[number, number]> = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];

const ORTHOGONAL_DIRS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const DIAGONAL_DIRS: ReadonlyArray<[number, number]> = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

const ALL_RAY_DIRS: ReadonlyArray<[number, number]> = [
  ...ORTHOGONAL_DIRS,
  ...DIAGONAL_DIRS,
];

function coordsOf(sq: string): { f: number; r: number } | null {
  if (!sq || sq.length < 2) return null;
  const f = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const r = Number(sq[1]);
  if (f < 0 || !Number.isFinite(r) || r < 1 || r > 8) return null;
  return { f, r };
}

function squareFromCoords(f: number, r: number): Square | null {
  if (f < 0 || f > 7 || r < 1 || r > 8) return null;
  return `${FILES[f]}${r}` as Square;
}

/**
 * Returns true iff `from -> to` follows Knight L-jump geometry (`|Δfile| * |Δrank| === 2`).
 */
export function isKnightJumpGeometry(from: string, to: string): boolean {
  const a = coordsOf(from);
  const b = coordsOf(to);
  if (!a || !b) return false;
  const df = Math.abs(b.f - a.f);
  const dr = Math.abs(b.r - a.r);
  return df * dr === 2;
}

/**
 * Computes all squares directly attacked/controlled by `pieceType` of `pieceColor` standing at `sq` on `chess`
 * (sliding rays stop at the first occupied square, inclusive).
 */
export function getControlledSquaresFrom(
  chess: Chess,
  sq: Square,
  pieceType: PieceSymbol,
  pieceColor: Color,
): Square[] {
  const c = coordsOf(sq);
  if (!c) return [];
  const out: Square[] = [];

  const traceRays = (dirs: ReadonlyArray<[number, number]>) => {
    for (const [df, dr] of dirs) {
      for (let step = 1; step <= 7; step += 1) {
        const nextSq = squareFromCoords(c.f + df * step, c.r + dr * step);
        if (!nextSq) break;
        out.push(nextSq);
        if (chess.get(nextSq)) break;
      }
    }
  };

  switch (pieceType) {
    case 'n':
      for (const [df, dr] of KNIGHT_DELTAS) {
        const nextSq = squareFromCoords(c.f + df, c.r + dr);
        if (nextSq) out.push(nextSq);
      }
      break;
    case 'b':
      traceRays(DIAGONAL_DIRS);
      break;
    case 'r':
      traceRays(ORTHOGONAL_DIRS);
      break;
    case 'q':
      traceRays(ALL_RAY_DIRS);
      break;
    case 'p': {
      const dir = pieceColor === 'w' ? 1 : -1;
      for (const df of [-1, 1]) {
        const nextSq = squareFromCoords(c.f + df, c.r + dir);
        if (nextSq) out.push(nextSq);
      }
      break;
    }
    case 'k':
      for (const [df, dr] of ALL_RAY_DIRS) {
        const nextSq = squareFromCoords(c.f + df, c.r + dr);
        if (nextSq) out.push(nextSq);
      }
      break;
  }

  return out;
}

interface XRayLineMatch {
  kind: 'pin' | 'skewer';
  frontSq: Square;
  frontType: PieceSymbol;
  backSq: Square;
  backType: PieceSymbol;
}

function detectXRayPinsAndSkewers(
  chess: Chess,
  fromSq: Square,
  pieceType: PieceSymbol,
  pieceColor: Color,
): XRayLineMatch[] {
  if (pieceType !== 'b' && pieceType !== 'r' && pieceType !== 'q') return [];
  const c = coordsOf(fromSq);
  if (!c) return [];
  const dirs =
    pieceType === 'b'
      ? DIAGONAL_DIRS
      : pieceType === 'r'
        ? ORTHOGONAL_DIRS
        : ALL_RAY_DIRS;

  const matches: XRayLineMatch[] = [];
  for (const [df, dr] of dirs) {
    let front: { sq: Square; type: PieceSymbol } | null = null;
    for (let step = 1; step <= 7; step += 1) {
      const sq = squareFromCoords(c.f + df * step, c.r + dr * step);
      if (!sq) break;
      const cell = chess.get(sq);
      if (!cell) continue;

      if (!front) {
        if (cell.color === pieceColor) break;
        front = { sq, type: cell.type };
      } else {
        if (cell.color === pieceColor) break;
        const frontVal = PIECE_VALUE_CP[front.type];
        const backVal = PIECE_VALUE_CP[cell.type];
        if (
          front.type !== 'k' &&
          (cell.type === 'k' || backVal >= frontVal + 170)
        ) {
          matches.push({
            kind: 'pin',
            frontSq: front.sq,
            frontType: front.type,
            backSq: sq,
            backType: cell.type,
          });
        } else if (
          (front.type === 'k' && backVal >= 320) ||
          (frontVal >= 500 && backVal >= 320 && frontVal > backVal)
        ) {
          matches.push({
            kind: 'skewer',
            frontSq: front.sq,
            frontType: front.type,
            backSq: sq,
            backType: cell.type,
          });
        }
        break;
      }
    }
  }
  return matches;
}

interface DiscoveredRayMatch {
  sliderSq: Square;
  sliderType: PieceSymbol;
  targetSq: Square;
  targetType: PieceSymbol;
}

function detectDiscoveredAttacks(
  afterChess: Chess,
  vacatedSq: Square,
  moverDestSq: Square,
  side: Color,
): DiscoveredRayMatch[] {
  const c = coordsOf(vacatedSq);
  if (!c) return [];
  const matches: DiscoveredRayMatch[] = [];

  for (const [df, dr] of ALL_RAY_DIRS) {
    const isDiagonal = df !== 0 && dr !== 0;
    let slider: { sq: Square; type: PieceSymbol } | null = null;

    // Look backward along (-df, -dr) for a friendly slider behind `vacatedSq`
    for (let step = 1; step <= 7; step += 1) {
      const backSq = squareFromCoords(c.f - df * step, c.r - dr * step);
      if (!backSq) break;
      if (backSq === moverDestSq) break;
      const cell = afterChess.get(backSq);
      if (!cell) continue;
      if (cell.color === side) {
        const canSlide = isDiagonal
          ? cell.type === 'b' || cell.type === 'q'
          : cell.type === 'r' || cell.type === 'q';
        if (canSlide) slider = { sq: backSq, type: cell.type };
      }
      break;
    }

    if (!slider) continue;

    // Trace forward along (+df, +dr) through `vacatedSq` to an enemy target
    for (let step = 1; step <= 7; step += 1) {
      const fwdSq = squareFromCoords(c.f + df * step, c.r + dr * step);
      if (!fwdSq) break;
      if (fwdSq === moverDestSq) break;
      const cell = afterChess.get(fwdSq);
      if (!cell) continue;
      if (cell.color !== side && PIECE_VALUE_CP[cell.type] >= 320) {
        matches.push({
          sliderSq: slider.sq,
          sliderType: slider.type,
          targetSq: fwdSq,
          targetType: cell.type,
        });
      }
      break;
    }
  }

  return matches;
}

function findOpponentPunishmentArrow(
  afterChess: Chess,
  sideWhoJustMoved: Color,
  punishmentUci?: string | null,
): { arrow: BoardArrowAnnotation; descVi: string } | null {
  if (afterChess.isGameOver()) return null;

  // 1. Check engine's top reply (`punishmentUci`) if it wins material or gives check
  if (punishmentUci && punishmentUci.length >= 4) {
    const parsed = parseUciMove(punishmentUci);
    if (parsed) {
      const probe = new Chess(afterChess.fen());
      const mv = applyUciMove(probe, punishmentUci);
      if (mv) {
        const isTacticalCapture = Boolean(
          mv.captured &&
            (PIECE_VALUE_CP[mv.captured] >= PIECE_VALUE_CP[mv.piece] ||
              seeGain(probe, mv.to) === 0),
        );
        if (isTacticalCapture || probe.inCheck()) {
          const attackerVi = PIECE_NAME_VI[mv.piece];
          const victimVi = mv.captured ? PIECE_NAME_VI[mv.captured] : null;
          return {
            arrow: {
              from: parsed.from,
              to: parsed.to,
              color: 'red',
              isKnightL: mv.piece === 'n' || isKnightJumpGeometry(parsed.from, parsed.to),
            },
            descVi: victimVi
              ? `Đối phương có thể dùng ${attackerVi} từ [${parsed.from}] ăn ngay ${victimVi} tại [${parsed.to}].`
              : `Đối phương phản công ngay bằng ${attackerVi} từ [${parsed.from}] lên [${parsed.to}] chiếu Vua.`,
          };
        }
      }
    }
  }

  // 2. Scan for the highest-loss hanging/undefended friendly piece on `afterChess`
  let worstTarget: { sq: Square; type: PieceSymbol; lossCp: number } | null = null;
  for (const row of afterChess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== sideWhoJustMoved || cell.type === 'k') continue;
      const loss = seeGain(afterChess, cell.square);
      if (loss >= 100 && (!worstTarget || loss > worstTarget.lossCp)) {
        worstTarget = { sq: cell.square, type: cell.type, lossCp: loss };
      }
    }
  }

  if (worstTarget) {
    const attackers = afterChess
      .moves({ verbose: true })
      .filter((m) => m.to === worstTarget!.sq && Boolean(m.captured))
      .sort((a, b) => PIECE_VALUE_CP[a.piece] - PIECE_VALUE_CP[b.piece]);
    if (attackers.length > 0) {
      const att = attackers[0];
      return {
        arrow: {
          from: att.from,
          to: att.to,
          color: 'red',
          isKnightL: att.piece === 'n' || isKnightJumpGeometry(att.from, att.to),
        },
        descVi: `${PIECE_NAME_VI[worstTarget.type]} tại [${worstTarget.sq}] bị hở, để ${PIECE_NAME_VI[att.piece]} đối phương từ [${att.from}] ăn mất.`,
      };
    }
  }

  return null;
}

export interface ExtractVisualAnnotationsParams {
  fenBefore: string;
  uci: string;
  fenAfter: string;
  quality: MoveQuality;
  bestMoveUci?: string;
  bestMoveSan?: string;
  punishmentUci?: string | null;
  sacrificedSquare?: string | null;
}

export interface ExtractedVisualAnnotations {
  arrows: BoardArrowAnnotation[];
  explainSpeechVi: string;
}

/**
 * Generates Chess.com-style multi-arrow visual explanations for any analyzed move:
 * - L-shaped 90° orthogonal Knight pressure/attack arrows (`isKnightL: true`)
 * - Central control & piece pressure rays (`orange`)
 * - Fork dual-target arrows, Pin/Skewer X-ray through-lines & Discovered attack rays (`orange`)
 * - Best-move suggestion (`green`) + Opponent threat/refutation (`red`) on inaccuracies/mistakes/blunders
 */
export function extractMoveVisualAnnotations(
  params: ExtractVisualAnnotationsParams,
): ExtractedVisualAnnotations {
  const parsed = parseUciMove(params.uci);
  if (!parsed) {
    return { arrows: [], explainSpeechVi: '' };
  }

  let beforeChess: Chess;
  let afterChess: Chess;
  try {
    beforeChess = new Chess(params.fenBefore);
    afterChess = new Chess(params.fenAfter);
  } catch {
    return { arrows: [], explainSpeechVi: '' };
  }

  const originPiece = beforeChess.get(parsed.from);
  if (!originPiece) {
    return { arrows: [], explainSpeechVi: '' };
  }

  const side = originPiece.color;
  const opp: Color = side === 'w' ? 'b' : 'w';
  const destPiece = afterChess.get(parsed.to);
  const movedType: PieceSymbol = destPiece?.type ?? parsed.promotion ?? originPiece.type;
  const pieceLabelVi = PIECE_NAME_VI[movedType];

  const isErrorMove =
    params.quality === 'inaccuracy' ||
    params.quality === 'mistake' ||
    params.quality === 'miss' ||
    params.quality === 'blunder';

  // --- Branch B: Inaccuracy / Mistake / Blunder -> Green Best Move + Red Punishment Threat ---
  if (isErrorMove) {
    const arrows: BoardArrowAnnotation[] = [];
    const notes: string[] = [];

    const punishment = findOpponentPunishmentArrow(
      afterChess,
      side,
      params.punishmentUci,
    );
    if (punishment) {
      arrows.push(punishment.arrow);
      notes.push(punishment.descVi);
    }

    if (params.bestMoveUci && params.bestMoveUci.length >= 4) {
      const bestParsed = parseUciMove(params.bestMoveUci);
      if (bestParsed && `${bestParsed.from}${bestParsed.to}` !== `${parsed.from}${parsed.to}`) {
        const bestOriginPiece = beforeChess.get(bestParsed.from);
        arrows.push({
          from: bestParsed.from,
          to: bestParsed.to,
          color: 'green',
          isKnightL:
            bestOriginPiece?.type === 'n' ||
            isKnightJumpGeometry(bestParsed.from, bestParsed.to),
        });
        const bestLabel = params.bestMoveSan ?? `${bestParsed.from}→${bestParsed.to}`;
        notes.push(
          `Nước tối ưu là ${bestLabel} (mũi tên xanh từ [${bestParsed.from}] tới [${bestParsed.to}]) giúp giữ vững thế trận và hóa giải nguy cơ.`,
        );
      }
    }

    return {
      arrows,
      explainSpeechVi:
        notes.join(' ') ||
        `Nước đi tại [${parsed.to}] làm giảm ưu thế; hãy bấm "Tốt nhất" để đối chiếu phương án chuẩn xác hơn.`,
    };
  }

  // --- Branch A: Good / Book / Best / Great / Brilliant -> Orange Tactical & Positional Pressure Lines ---
  const arrows: BoardArrowAnnotation[] = [];
  const seenPairs = new Set<string>();
  const addArrow = (a: BoardArrowAnnotation) => {
    const key = `${a.from}->${a.to}`;
    if (seenPairs.has(key) || a.from === a.to) return;
    seenPairs.add(key);
    arrows.push({
      ...a,
      isKnightL: a.isKnightL ?? isKnightJumpGeometry(a.from, a.to),
    });
  };

  const explanations: string[] = [];

  // 1. Castling (`O-O` / `O-O-O`): show activated Rook's central/file pressure!
  const castleRook =
    originPiece.type === 'k' ? getCompanionRookCastleMove(parsed.from, parsed.to) : null;
  if (castleRook) {
    const rookControls = getControlledSquaresFrom(
      afterChess,
      castleRook.rookTo,
      'r',
      side,
    );
    for (const sq of rookControls) {
      if (CENTER_SQUARES.has(sq) || afterChess.get(sq)?.color === opp) {
        addArrow({ from: castleRook.rookTo, to: sq, color: 'orange' });
        if (arrows.length >= 2) break;
      }
    }
    return {
      arrows,
      explainSpeechVi: `Nhập thành đưa Vua về [${parsed.to}] an toàn đồng thời kích hoạt Xe tại [${castleRook.rookTo}] kiểm soát cột trung tâm.`,
    };
  }

  // 2. X-Ray Pins & Skewers along sliding piece rays (`B`, `R`, `Q`)
  const xrays = detectXRayPinsAndSkewers(afterChess, parsed.to, movedType, side);
  for (const xr of xrays) {
    addArrow({ from: parsed.to, to: xr.backSq, color: 'orange' });
    explanations.push(
      xr.kind === 'pin'
        ? `${pieceLabelVi} ở [${parsed.to}] ghim ${PIECE_NAME_VI[xr.frontType]} tại [${xr.frontSq}] vào ${PIECE_NAME_VI[xr.backType]} phía sau ở [${xr.backSq}].`
        : `${pieceLabelVi} ở [${parsed.to}] tạo đòn xiên qua ${PIECE_NAME_VI[xr.frontType]} [${xr.frontSq}] nhắm thẳng tới ${PIECE_NAME_VI[xr.backType]} [${xr.backSq}].`,
    );
    if (arrows.length >= 3) break;
  }

  // 3. Discovered Attacks / Discovered Checks uncovered by vacating `parsed.from`
  const discovered = detectDiscoveredAttacks(afterChess, parsed.from, parsed.to, side);
  for (const disc of discovered) {
    if (arrows.length >= 3) break;
    addArrow({ from: disc.sliderSq, to: disc.targetSq, color: 'orange' });
    explanations.push(
      `Khi rời ô [${parsed.from}], bạn mở đường cho ${PIECE_NAME_VI[disc.sliderType]} ở [${disc.sliderSq}] bắn thẳng vào ${PIECE_NAME_VI[disc.targetType]} tại [${disc.targetSq}].`,
    );
  }

  // 4. Direct Attacks, Forks & Central Control (`d4, e4, d5, e5`) from `parsed.to`
  const controlled = getControlledSquaresFrom(afterChess, parsed.to, movedType, side);
  const candidates: Array<{
    sq: Square;
    score: number;
    kind: 'check' | 'threat' | 'center_enemy' | 'center_empty';
    enemyType?: PieceSymbol;
  }> = [];

  for (const sq of controlled) {
    if (sq === parsed.from) continue;
    const cell = afterChess.get(sq);
    if (cell && cell.color === side) continue;

    const isCenter = CENTER_SQUARES.has(sq);

    if (cell && cell.color === opp) {
      if (cell.type === 'k') {
        candidates.push({ sq, score: 1000, kind: 'check', enemyType: 'k' });
      } else {
        const enemyVal = PIECE_VALUE_CP[cell.type];
        const moverVal = PIECE_VALUE_CP[movedType];
        const enemyDefended = afterChess.isAttacked(sq, opp);
        if (enemyVal > moverVal || !enemyDefended || enemyVal >= 320) {
          candidates.push({
            sq,
            score: (enemyVal > moverVal || !enemyDefended ? 680 : 440) + enemyVal * 0.15 + (isCenter ? 60 : 0),
            kind: isCenter && cell.type === 'p' ? 'center_enemy' : 'threat',
            enemyType: cell.type,
          });
        } else if (isCenter) {
          candidates.push({
            sq,
            score: 530,
            kind: 'center_enemy',
            enemyType: cell.type,
          });
        }
      }
    } else if (isCenter) {
      candidates.push({
        sq,
        score: 485,
        kind: 'center_empty',
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const remainingSlots = Math.max(0, 3 - arrows.length);
  const picked = candidates.slice(0, Math.min(remainingSlots, 2));

  for (const c of picked) {
    addArrow({
      from: parsed.to,
      to: c.sq,
      color:
        params.quality === 'tricky'
          ? 'purple'
          : params.quality === 'brilliant' && c.kind === 'check'
            ? 'teal'
            : 'orange',
      isKnightL: movedType === 'n' || isKnightJumpGeometry(parsed.to, c.sq),
    });
  }

  if (picked.length >= 2 && picked.every((p) => p.enemyType && PIECE_VALUE_CP[p.enemyType] >= 320)) {
    const t1 = `${PIECE_NAME_VI[picked[0].enemyType!]} [${picked[0].sq}]`;
    const t2 = `${PIECE_NAME_VI[picked[1].enemyType!]} [${picked[1].sq}]`;
    explanations.unshift(
      `Đòn tấn công kép! ${pieceLabelVi} ở [${parsed.to}] đồng thời uy hiếp ${t1} và ${t2}.`,
    );
  } else if (picked.length > 0 && explanations.length === 0) {
    const targetPhrases = picked.map((p) =>
      p.enemyType
        ? `${PIECE_NAME_VI[p.enemyType]} tại [${p.sq}]`
        : `ô trung tâm [${p.sq}]`,
    );
    explanations.push(
      `${pieceLabelVi} tại [${parsed.to}] gia tăng sức ép trực tiếp lên ${targetPhrases.join(' và ')}.`,
    );
  }

  if (
    params.quality === 'brilliant' &&
    params.sacrificedSquare &&
    explanations.length > 0
  ) {
    explanations.unshift(
      `Nước thí quân thiên tài chấp nhận bỏ quân ở [${params.sacrificedSquare}] để mở toang mũi nhọn tấn công!`,
    );
  } else if (params.quality === 'tricky') {
    explanations.unshift(
      `Nước gài bẫy hiểm hóc (!?) đặt đối phương vào bài toán phòng thủ cực hẹp trong thực chiến!`,
    );
  }

  return {
    arrows,
    explainSpeechVi:
      explanations.join(' ') ||
      `${pieceLabelVi} phát triển lên [${parsed.to}] giúp củng cố cấu trúc quân và cải thiện quyền kiểm soát bàn cờ.`,
  };
}
