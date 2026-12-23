import { Chess, type Move, type Square } from 'chess.js';
import type { MoveQuality, TacticalMotif } from '@/shared/types';
import {
  applyUciMove,
  findHangingPieces,
  getMaterialBalanceCp,
  moveToUci,
  PIECE_NAME_VI,
  PIECE_VALUE_CP,
} from '../chess/boardUtils';
import {
  evaluateAfterMove2PlyExact,
  evaluateAfterMove3Ply,
  evaluatePositionBalancedCp,
  isBookMove,
  rankMoves,
} from '../engine/localEngine';
import {
  classifyChessComMoveV2,
  detectGenuineSacrifice,
  extractTrickySignals,
  seeGain,
  winPctFromCp,
  type GenuineSacrifice,
} from '../engine/seeAndWinProb';

export interface CoachMoveAnalysis {
  quality: MoveQuality;
  motif: TacticalMotif;
  cpLoss: number;
  bestMoveUci: string;
  bestMoveSan: string;
  coachSpeechVi: string;
  coachSpeechActorVi: string;
  highlightSquares: string[];
  sacrificedPiece?: 'p' | 'n' | 'b' | 'r' | 'q' | null;
  sacrificedSquare?: string | null;
  netSacrificeCp?: number;
}

/**
 * Returns true ONLY for moves worthy of live match commentary:
 * - Brilliant (`!!` - Nước đi thiên tài)
 * - Mistake (`?` - Sai lầm)
 * - Blunder (`??` - Sai lầm nghiêm trọng)
 */
export function shouldCommentateLiveMatchMove(
  analysis: CoachMoveAnalysis | null | undefined,
): boolean {
  if (!analysis) return false;
  return (
    analysis.quality === 'brilliant' ||
    analysis.quality === 'mistake' ||
    analysis.quality === 'blunder'
  );
}

export function buildCoachMoveNarrative(params: {
  playedMove: Move;
  afterChess: Chess;
  quality: MoveQuality;
  bestMoveSan: string;
  cpLoss: number;
  matDiffPov: number;
  sacrifice: GenuineSacrifice | null;
}): {
  motif: TacticalMotif;
  coachSpeechActorVi: string;
  coachSpeechVi: string;
  highlightSquares: string[];
} {
  const { playedMove, afterChess, quality, bestMoveSan, cpLoss, matDiffPov, sacrifice } = params;
  const side = playedMove.color;
  const hangingAfter = findHangingPieces(afterChess, side);
  const isCheckmate = afterChess.isCheckmate();
  const isCheck = afterChess.inCheck();
  const pieceLabel = PIECE_NAME_VI[playedMove.piece];
  const highlights: Square[] = [playedMove.to];

  let motif: TacticalMotif = 'positional';
  let coachSpeechActorVi = '';

  if (isCheckmate) {
    motif = 'checkmate';
    coachSpeechActorVi = `Tuyệt đỉnh! {ACTOR} đi ${playedMove.san} khóa hết đường thoát của Vua đối phương — chiếu hết!`;
  } else if (quality === 'brilliant' && sacrifice) {
    motif = 'fork';
    const sacLabel = PIECE_NAME_VI[sacrifice.sacrificedPiece];
    highlights.push(sacrifice.sacrificedSquare);
    if (sacrifice.kind === 'direct') {
      coachSpeechActorVi = `Nước đi thiên tài!! {ACTOR} táo bạo thí ${sacLabel} ở [${sacrifice.sacrificedSquare}] (${playedMove.san}) để mở toang thế tấn công quyết định!`;
    } else {
      coachSpeechActorVi = `Nước đi thiên tài!! {ACTOR} chơi ${playedMove.san}, chấp nhận bỏ ${sacLabel} ở [${sacrifice.sacrificedSquare}] để tung đòn phản công chí mạng!`;
    }
  } else if (quality === 'great') {
    motif = isCheck ? 'fork' : 'positional';
    coachSpeechActorVi = `Nước đi tuyệt vời! ${playedMove.san} là nước chính xác duy nhất giúp {actor} giữ trọn thế chủ động sắc bén.`;
  } else if (quality === 'tricky') {
    motif = sacrifice || isCheck ? 'fork' : 'positional';
    coachSpeechActorVi = `Nước đi hiểm hóc! {ACTOR} chơi ${playedMove.san} gài bẫy chiến thuật lên [${playedMove.to}], gia tăng sức ép buộc đối phương phải tìm đúng đường đỡ duy nhất.`;
  } else if (quality === 'blunder') {
    if (hangingAfter.length > 0) {
      motif = 'hanging_piece';
      const targetSq = hangingAfter[0];
      highlights.push(targetSq);
      coachSpeechActorVi = `Sai lầm nghiêm trọng! Sau ${playedMove.san} của {actor}, quân ở [${targetSq}] bị bỏ không. Nước an toàn hơn là ${bestMoveSan}.`;
    } else {
      motif = 'blunder_drop';
      const lossPawns = Math.min(15, cpLoss / 100).toFixed(1);
      coachSpeechActorVi = `Sai lầm nghiêm trọng! Nước ${playedMove.san} khiến {actor} đánh rơi lợi thế lớn (−${lossPawns} điểm). {ACTOR} nên đi ${bestMoveSan}.`;
    }
  } else if (quality === 'miss') {
    motif = 'blunder_drop';
    coachSpeechActorVi = `Đáng tiếc! {ACTOR} đi ${playedMove.san} và bỏ lỡ cơ hội tung đòn ${bestMoveSan} để giành ưu thế rõ rệt.`;
  } else if (quality === 'mistake') {
    if (hangingAfter.length > 0) {
      motif = 'hanging_piece';
      const targetSq = hangingAfter[0];
      highlights.push(targetSq);
      coachSpeechActorVi = `Sai lầm! Nước ${playedMove.san} của {actor} làm quân ở [${targetSq}] không ai bảo vệ. Nên cân nhắc ${bestMoveSan}.`;
    } else {
      motif = 'blunder_drop';
      const lossPawns = Math.min(12, cpLoss / 100).toFixed(1);
      coachSpeechActorVi = `Sai lầm! Nước ${playedMove.san} làm {actor} suy giảm thế trận (−${lossPawns} điểm). Nước tốt hơn là ${bestMoveSan}.`;
    }
  } else if (quality === 'book') {
    motif = 'center_control';
    coachSpeechActorVi = `Đúng bài khai cuộc (${playedMove.san}): {actor} đưa ${pieceLabel} lên [${playedMove.to}] giúp giữ trung tâm và mở quân nhanh.`;
  } else if (playedMove.flags.includes('k') || playedMove.flags.includes('q')) {
    motif = 'king_safety';
    coachSpeechActorVi = `Rất tốt! {ACTOR} nhập thành (${playedMove.san}) giúp giấu Vua an toàn và đưa Xe ra trận.`;
  } else if (playedMove.captured && matDiffPov >= 100) {
    motif = 'material_gain';
    coachSpeechActorVi = `Chính xác! {ACTOR} đi ${playedMove.san} ăn hơn quân và gia tăng ưu thế.`;
  } else if (playedMove.piece === 'q' && afterChess.moveNumber() <= 5 && quality !== 'best') {
    motif = 'early_queen';
    coachSpeechActorVi = `Lưu ý: {ACTOR} đưa Hậu ra sớm (${playedMove.san}) dễ bị Mã hoặc Tượng đối phương đuổi mất nhịp.`;
  } else if (isCheck) {
    motif = 'fork';
    coachSpeechActorVi = `Nước chiếu ${playedMove.san} buộc Vua đối phương phải đỡ, giúp {actor} giữ quyền chủ động.`;
  } else if (quality === 'inaccuracy') {
    motif = 'development';
    coachSpeechActorVi = `Nước ${playedMove.san} của {actor} hơi chậm nhịp; đi ${bestMoveSan} sẽ tạo sức ép tốt hơn.`;
  } else {
    coachSpeechActorVi = `Nước ${playedMove.san} rất chắc chắn, giúp {actor} đặt ${pieceLabel} ở vị trí đẹp [${playedMove.to}].`;
  }

  const coachSpeechVi = coachSpeechActorVi
    .replace(/\{ACTOR\}/g, 'Bạn')
    .replace(/\{actor\}/g, 'bạn');

  return {
    motif,
    coachSpeechActorVi,
    coachSpeechVi,
    highlightSquares: Array.from(new Set(highlights)),
  };
}

export function analyzeSingleMoveWithCoach(
  fenBefore: string,
  moveSanOrUci: string,
): CoachMoveAnalysis | null {
  const beforeRef = new Chess(fenBefore);
  const afterChess = new Chess(fenBefore);
  const side = afterChess.turn();

  const ranked = rankMoves(fenBefore, 2);
  if (ranked.length === 0) return null;

  const best = ranked[0];
  let playedMove: Move;
  try {
    playedMove = afterChess.move(moveSanOrUci);
  } catch {
    return null;
  }

  const playedUci = moveToUci(playedMove);
  const inBook = isBookMove(fenBefore, playedUci);
  const foundCandidate = ranked.find((c) => c.uci === playedUci) ?? best;

  let bestMoveUci = best.uci;
  let bestMoveSan = best.san;
  let bestPov = side === 'w' ? best.scoreWhiteCp : -best.scoreWhiteCp;
  let playedPov = side === 'w' ? foundCandidate.scoreWhiteCp : -foundCandidate.scoreWhiteCp;
  if (bestPov - playedPov >= 180) {
    const exactWhite2 = evaluateAfterMove2PlyExact(afterChess);
    playedPov = side === 'w' ? exactWhite2 : -exactWhite2;
  }

  const preEvalWhite = evaluatePositionBalancedCp(fenBefore);
  const preEvalPov = side === 'w' ? preEvalWhite : -preEvalWhite;
  const matBefore = getMaterialBalanceCp(beforeRef);
  const matAfter = getMaterialBalanceCp(afterChess);
  const preMaterialLeadPovCp = side === 'w' ? matBefore : -matBefore;
  const matDiffPov = side === 'w' ? matAfter - matBefore : matBefore - matAfter;
  const isCheckmate = afterChess.isCheckmate();

  const candidateSac = !inBook && !isCheckmate
    ? detectGenuineSacrifice(beforeRef, afterChess, playedMove)
    : null;

  let verifiedSacrifice: GenuineSacrifice | null = null;
  let playedMateInPov: number | null = null;

  if (candidateSac) {
    const swindleMode = preEvalPov <= -240;
    const floorPovCp = swindleMode ? -5 : Math.max(75, preEvalPov - 40);
    const deepWhite = evaluateAfterMove3Ply(afterChess, floorPovCp);
    const deepPlayedPov = side === 'w' ? deepWhite : -deepWhite;
    const isForcedMateSac = deepPlayedPov >= 50000;
    if (isForcedMateSac) {
      playedMateInPov = Math.max(
        1,
        Math.min(7, Math.round((90000 - Math.min(89900, deepPlayedPov)) / 100) || 3),
      );
    }

    // CRITICAL: Must be STRICTLY GREATER (`>`) than fail-hard `floorPovCp` so clamped refutations never pass!
    if (deepPlayedPov > floorPovCp && (isForcedMateSac || deepPlayedPov >= preEvalPov - 35)) {
      let deepBestPov = Math.max(bestPov, deepPlayedPov);
      if (!isForcedMateSac && best.uci !== playedUci) {
        const bestBoard = new Chess(fenBefore);
        if (applyUciMove(bestBoard, best.uci)) {
          const bestWhite3 = evaluateAfterMove3Ply(bestBoard, deepPlayedPov - 40);
          const candidateBest3 = side === 'w' ? bestWhite3 : -bestWhite3;
          if (candidateBest3 > deepPlayedPov - 40) {
            deepBestPov = Math.max(bestPov, candidateBest3);
          }
        }
      }

      const deepCpLoss = Math.max(0, Math.round(deepBestPov - deepPlayedPov));
      if (isForcedMateSac || deepCpLoss <= 35) {
        bestPov = Math.max(deepBestPov, deepPlayedPov);
        playedPov = deepPlayedPov;
        verifiedSacrifice = candidateSac;
        if (deepPlayedPov >= deepBestPov) {
          bestMoveUci = playedUci;
          bestMoveSan = playedMove.san;
        }
      } else {
        bestPov = Math.max(bestPov, deepBestPov);
      }
    } else {
      // Refuted sacrifice / piece blunder: measure exact 2-ply score without fail-hard floor clamping!
      const exactRefutedWhite = evaluateAfterMove2PlyExact(afterChess);
      const exactRefutedPov = side === 'w' ? exactRefutedWhite : -exactRefutedWhite;
      playedPov = Math.min(playedPov, exactRefutedPov);
    }
  }

  const clampedBest = Math.max(-1500, Math.min(1500, bestPov));
  const clampedPlayed = Math.max(-1500, Math.min(1500, playedPov));
  const cpLoss = playedPov >= bestPov ? 0 : Math.max(0, Math.round(clampedBest - clampedPlayed));

  const beforeWinPctPov = winPctFromCp(Math.max(preEvalPov, bestPov));
  const bestWinPctPov = winPctFromCp(bestPov);
  const playedWinPctPov = winPctFromCp(playedPov);
  const secondBestWinPctPov =
    ranked.length > 1
      ? winPctFromCp(side === 'w' ? ranked[1].scoreWhiteCp : -ranked[1].scoreWhiteCp)
      : null;

  const hadNonSacMateIn1 =
    verifiedSacrifice !== null && beforeWinPctPov > 93
      ? beforeRef.moves({ verbose: true }).some((m) => {
          beforeRef.move(m);
          const mated = beforeRef.isCheckmate();
          beforeRef.undo();
          return mated;
        })
      : false;

  const isUndefendedFreeCapture = Boolean(
    playedMove.captured &&
      PIECE_VALUE_CP[playedMove.captured] >= 300 &&
      seeGain(afterChess, playedMove.to) === 0,
  );

  const trickySignals = extractTrickySignals({
    beforeChess: beforeRef,
    afterChess,
    playedMove,
    bestMoveUci,
  });

  const quality = classifyChessComMoveV2({
    inBook,
    isCheckmate,
    playedUci,
    bestUci: bestMoveUci,
    cpLoss,
    beforeWinPctPov,
    priorWinPctPov: winPctFromCp(preEvalPov),
    bestWinPctPov,
    playedWinPctPov,
    secondBestWinPctPov,
    legalMoveCount: ranked.length,
    sacrifice: verifiedSacrifice,
    playedMateInPov,
    preMaterialLeadPovCp,
    hadNonSacMateIn1,
    isRoutineRecapture: false,
    isUndefendedFreeCapture,
    isUnderpromotion: Boolean(playedMove.promotion && playedMove.promotion !== 'q'),
    hasFailingAlternativeCapture: false,
    trickySignals,
  });

  const narrative = buildCoachMoveNarrative({
    playedMove,
    afterChess,
    quality,
    bestMoveSan,
    cpLoss,
    matDiffPov,
    sacrifice: quality === 'brilliant' ? verifiedSacrifice : null,
  });

  return {
    quality,
    motif: narrative.motif,
    cpLoss,
    bestMoveUci,
    bestMoveSan,
    coachSpeechVi: narrative.coachSpeechVi,
    coachSpeechActorVi: narrative.coachSpeechActorVi,
    highlightSquares: narrative.highlightSquares,
    sacrificedPiece: verifiedSacrifice?.sacrificedPiece ?? null,
    sacrificedSquare: verifiedSacrifice?.sacrificedSquare ?? null,
    netSacrificeCp: verifiedSacrifice?.netSacrificeCp,
  };
}

export async function fetchEnhancedCoachSpeech(params: {
  fenBefore: string;
  playedSan: string;
  bestSan: string;
  fallbackSpeech: string;
}): Promise<string | null> {
  const baseUrl = import.meta.env.VITE_BACKEND_URL;
  if (!baseUrl) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/coach/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { speechVi?: string };
    return data.speechVi ?? null;
  } catch {
    return null;
  }
}
