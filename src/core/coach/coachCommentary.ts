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

function describePunishmentConsequenceVi(
  afterChess: Chess,
  punishmentUci?: string | null,
): { clauseVi: string | null; punishmentMove: Move | null } {
  if (!punishmentUci || afterChess.isGameOver()) {
    return { clauseVi: null, punishmentMove: null };
  }
  try {
    const sim = new Chess(afterChess.fen());
    const pMove = applyUciMove(sim, punishmentUci);
    if (!pMove) {
      return { clauseVi: null, punishmentMove: null };
    }
    if (sim.isCheckmate()) {
      return {
        clauseVi: `mở đường cho đối phương chiếu hết ngay bằng ${pMove.san}`,
        punishmentMove: pMove,
      };
    }
    if (pMove.captured && sim.inCheck()) {
      const capLabel = PIECE_NAME_VI[pMove.captured];
      return {
        clauseVi: `để đối phương khai thác ngay bằng ${pMove.san} ăn ${capLabel} kèm chiếu Vua`,
        punishmentMove: pMove,
      };
    }
    if (sim.inCheck()) {
      return {
        clauseVi: `tạo cơ hội cho đối phương phản đòn bằng ${pMove.san} chiếu Vua`,
        punishmentMove: pMove,
      };
    }
    if (pMove.captured) {
      const capLabel = PIECE_NAME_VI[pMove.captured];
      return {
        clauseVi: `để đối phương khai thác ngay bằng ${pMove.san} ăn ${capLabel}`,
        punishmentMove: pMove,
      };
    }
    if (pMove.promotion) {
      const promoLabel = PIECE_NAME_VI[pMove.promotion];
      return {
        clauseVi: `để đối phương băng xuống phong ${promoLabel} bằng ${pMove.san}`,
        punishmentMove: pMove,
      };
    }
    return {
      clauseVi: `tạo điều kiện cho đối phương phản công bằng ${pMove.san}`,
      punishmentMove: pMove,
    };
  } catch {
    return { clauseVi: null, punishmentMove: null };
  }
}

function computeRemainingNonKingPoints(chess: Chess): number {
  let pts = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.type === 'k') continue;
      pts +=
        cell.type === 'q'
          ? 9
          : cell.type === 'r'
            ? 5
            : cell.type === 'b' || cell.type === 'n'
              ? 3
              : 1;
    }
  }
  return pts;
}

function findNewlyDefendedFriendlyPieceVi(
  beforeChess: Chess | undefined,
  afterChess: Chess,
  playedMove: Move,
): { pieceLabel: string; square: Square } | null {
  if (!beforeChess || playedMove.captured) return null;
  const side = playedMove.color;
  const oppSide = side === 'w' ? 'b' : 'w';
  for (const row of afterChess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== side || cell.type === 'k' || cell.square === playedMove.to) {
        continue;
      }
      if (!afterChess.isAttacked(cell.square, oppSide)) continue;
      const defendedBefore = beforeChess.isAttacked(cell.square, side);
      const defendedNow = afterChess.isAttacked(cell.square, side);
      if (!defendedBefore && defendedNow) {
        return { pieceLabel: PIECE_NAME_VI[cell.type], square: cell.square };
      }
    }
  }
  return null;
}

function hasNoFriendlyPawnOnFile(chess: Chess, fileChar: string, side: 'w' | 'b'): boolean {
  const fileIdx = 'abcdefgh'.indexOf(fileChar);
  if (fileIdx < 0) return false;
  const board = chess.board();
  for (let r = 0; r < 8; r += 1) {
    const cell = board[r][fileIdx];
    if (cell && cell.type === 'p' && cell.color === side) {
      return false;
    }
  }
  return true;
}

function buildSmartPositionalMoveNarrative(params: {
  playedMove: Move;
  beforeChess?: Chess;
  afterChess: Chess;
}): { motif: TacticalMotif; speechActorVi: string; extraSquare?: Square } {
  const { playedMove, beforeChess, afterChess } = params;
  const side = playedMove.color;
  const pieceLabel = PIECE_NAME_VI[playedMove.piece];
  const plyNumber = (afterChess.moveNumber() - 1) * 2 + (side === 'b' ? 1 : 0);
  const relRank = side === 'w' ? Number(playedMove.to[1]) : 9 - Number(playedMove.to[1]);
  const wasInCheck = beforeChess ? beforeChess.inCheck() : false;
  const isEndgame = computeRemainingNonKingPoints(afterChess) <= 14;

  // 1. Pawn promotion
  if (playedMove.promotion) {
    const promoLabel = PIECE_NAME_VI[playedMove.promotion];
    return {
      motif: 'promotion',
      speechActorVi: `Bước ngoặt lớn! {ACTOR} đi ${playedMove.san} phong cấp thành ${promoLabel} tại [${playedMove.to}], tạo ưu thế vật chất áp đảo.`,
    };
  }

  // 2. King / piece escaping or resolving check
  if (wasInCheck) {
    if (playedMove.piece === 'k') {
      return {
        motif: 'king_safety',
        speechActorVi: `Xử lý bình tĩnh: {ACTOR} đi ${playedMove.san} đưa Vua thoát khỏi đường chiếu về [${playedMove.to}] an toàn.`,
      };
    }
    return {
      motif: 'king_safety',
      speechActorVi: `Phòng thủ chuẩn xác: {ACTOR} chơi ${playedMove.san} lên [${playedMove.to}] hóa giải ngay nước chiếu của đối phương.`,
    };
  }

  // 3. Recapture / equal trade
  if (playedMove.captured) {
    const capLabel = PIECE_NAME_VI[playedMove.captured];
    const speechActorVi =
      plyNumber % 2 === 0
        ? `Trao đổi quân hợp lý: {ACTOR} đi ${playedMove.san} ăn lại ${capLabel} tại [${playedMove.to}], giữ cân bằng chất và thế chủ động.`
        : `Đổi quân gọn gàng: Nước ${playedMove.san} giúp {actor} thu hồi ${capLabel} ở [${playedMove.to}] và ổn định cấu trúc bàn cờ.`;
    return { motif: 'positional', speechActorVi };
  }

  // 4. Endgame active King march (<= 14 non-king points remaining)
  if (isEndgame && playedMove.piece === 'k') {
    const speechActorVi =
      plyNumber % 2 === 0
        ? `Kỹ thuật tàn cuộc chuẩn: {ACTOR} tích cực điều Vua bằng ${playedMove.san} lên [${playedMove.to}] để chi viện cho Tốt và kiểm soát ô trọng yếu.`
        : `Kích hoạt Vua cờ tàn: Nước ${playedMove.san} đưa Vua của {actor} tiến lên [${playedMove.to}], đóng vai trò quân chiến đấu chủ lực.`;
    return { motif: 'positional', speechActorVi };
  }

  // 5. Passed / advanced pawn push to relative rank 6 or 7
  if (playedMove.piece === 'p' && relRank >= 6) {
    return {
      motif: 'promotion',
      speechActorVi: `Đẩy Tốt thông nguy hiểm: {ACTOR} dâng ${playedMove.san} áp sát [${playedMove.to}], tạo mối đe dọa phong cấp buộc đối phương phải lùi về giữ.`,
    };
  }

  // 6. Central pawn control (d4/e4/d5/e5/c4/c5)
  if (
    playedMove.piece === 'p' &&
    (playedMove.to === 'd4' ||
      playedMove.to === 'e4' ||
      playedMove.to === 'd5' ||
      playedMove.to === 'e5' ||
      playedMove.to === 'c4' ||
      playedMove.to === 'c5')
  ) {
    const speechActorVi =
      plyNumber % 2 === 0
        ? `Kiểm soát trung tâm: {ACTOR} đẩy Tốt ${playedMove.san} chiếm điểm tựa [${playedMove.to}], mở rộng không gian và hạn chế tầm hoạt động của đối phương.`
        : `Củng cố trục trung tâm: Nước ${playedMove.san} đặt Tốt tại [${playedMove.to}] giúp {actor} tạo bàn đạp vững chắc cho các quân nhẹ triển khai.`;
    return { motif: 'center_control', speechActorVi };
  }

  // 7. Minor piece development from back rank
  if (
    (playedMove.piece === 'n' || playedMove.piece === 'b') &&
    ((side === 'w' && playedMove.from[1] === '1') || (side === 'b' && playedMove.from[1] === '8'))
  ) {
    const speechActorVi =
      plyNumber % 2 === 0
        ? `Phát triển quân nhẹ chuẩn mực: {ACTOR} đưa ${pieceLabel} rời hàng đáy bằng ${playedMove.san} lên [${playedMove.to}], tăng tốc kết nối hai Xe.`
        : `Triển khai lực lượng nhịp nhàng: Nước ${playedMove.san} đưa ${pieceLabel} của {actor} nhập cuộc tại [${playedMove.to}], hướng tầm nhìn vào trung tâm.`;
    return { motif: 'development', speechActorVi };
  }

  // 8. Rook to 7th rank or central/open/semi-open file
  if (playedMove.piece === 'r') {
    const destFile = playedMove.to[0];
    if (relRank === 7) {
      return {
        motif: 'positional',
        speechActorVi: `Đột nhập hàng ngang xung yếu: {ACTOR} điều Xe ${playedMove.san} chiếm chốt [${playedMove.to}], trực tiếp đe dọa hàng Tốt đáy và kìm hãm Vua đối phương.`,
      };
    }
    if (
      destFile === 'c' ||
      destFile === 'd' ||
      destFile === 'e' ||
      destFile === 'f' ||
      hasNoFriendlyPawnOnFile(afterChess, destFile, side)
    ) {
      return {
        motif: 'positional',
        speechActorVi: `Chiếm tuyến cột dọc: {ACTOR} điều Xe ${playedMove.san} về [${playedMove.to}], kiểm soát trục dọc chiến lược để sẵn sàng thâm nhập.`,
      };
    }
    return {
      motif: 'positional',
      speechActorVi: `Tái bố trí quân nặng: Nước ${playedMove.san} đưa Xe của {actor} sang [${playedMove.to}] nhằm tăng cường sự phối hợp tuyến sau.`,
    };
  }

  // 9. Defending an attacked friendly piece
  const defended = findNewlyDefendedFriendlyPieceVi(beforeChess, afterChess, playedMove);
  if (defended) {
    return {
      motif: 'positional',
      extraSquare: defended.square,
      speechActorVi: `Gia cố phòng tuyến: Nước ${playedMove.san} đưa ${pieceLabel} tới [${playedMove.to}] kịp thời bảo vệ ${defended.pieceLabel} đang bị đối phương nhắm tới.`,
    };
  }

  // 10. Minor piece outpost / active centralization
  if (
    (playedMove.piece === 'n' || playedMove.piece === 'b') &&
    ['c4', 'd4', 'e4', 'f4', 'c5', 'd5', 'e5', 'f5', 'b5', 'g5', 'b4', 'g4'].includes(
      playedMove.to,
    )
  ) {
    const speechActorVi =
      plyNumber % 2 === 0
        ? `Chiếm tiền đồn chiến lược: {ACTOR} điều ${pieceLabel} bằng ${playedMove.san} lên ô mạnh [${playedMove.to}], tỏa sức ép sang phần sân đối phương.`
        : `Cải thiện tầm hoạt động: Nước ${playedMove.san} đặt ${pieceLabel} của {actor} vào vị trí linh hoạt [${playedMove.to}], gây khó khăn cho kế hoạch đối thủ.`;
    return { motif: 'positional', speechActorVi };
  }

  // 11. Queen coordination / active repositioning
  if (playedMove.piece === 'q') {
    const speechActorVi =
      plyNumber % 2 === 0
        ? `Phối hợp Hậu linh hoạt: {ACTOR} điều Hậu ${playedMove.san} sang [${playedMove.to}], kết nối hỏa lực với các quân chủ lực trên bàn cờ.`
        : `Điều chuyển Hậu chuẩn xác: Nước ${playedMove.san} giúp {actor} đặt Hậu ở [${playedMove.to}], vừa giữ thế an toàn vừa rình rập điểm yếu đối phương.`;
    return { motif: 'positional', speechActorVi };
  }

  // 12. Pawn prophylaxis / structure / space gain
  if (playedMove.piece === 'p') {
    if (
      playedMove.to === 'h3' ||
      playedMove.to === 'a3' ||
      playedMove.to === 'h6' ||
      playedMove.to === 'a6'
    ) {
      return {
        motif: 'positional',
        speechActorVi: `Nước cờ phòng ngừa tinh tế: {ACTOR} đẩy Tốt biên ${playedMove.san} lên [${playedMove.to}], kiểm soát ô nhảy của quân nhẹ đối phương và mở cửa sổ an toàn.`,
      };
    }
    const speechActorVi =
      plyNumber % 2 === 0
        ? `Củng cố cấu trúc Tốt: {ACTOR} chơi ${playedMove.san} tiến lên [${playedMove.to}], tạo mắt xích vững chắc che chắn cho các quân phía sau.`
        : `Mở rộng không gian: Nước ${playedMove.san} đẩy Tốt lên [${playedMove.to}] giúp {actor} chuẩn bị kế hoạch triển khai thế trận tiếp theo.`;
    return { motif: 'positional', speechActorVi };
  }

  // 13. King prophylaxis or general piece repositioning (3 rotating variants so consecutive plies never repeat)
  if (playedMove.piece === 'k') {
    return {
      motif: 'king_safety',
      speechActorVi: `Củng cố an toàn Vua: {ACTOR} nhích Vua ${playedMove.san} về [${playedMove.to}], chủ động tránh khỏi các đường mở nguy hiểm.`,
    };
  }

  const maneuverVariants = [
    `Điều quân có chiều sâu: Nước ${playedMove.san} giúp {actor} đưa ${pieceLabel} về [${playedMove.to}] để duy trì sự gắn kết toàn đội hình.`,
    `Nước cờ vị trí chắc chắn: {ACTOR} chơi ${playedMove.san} đặt ${pieceLabel} tại [${playedMove.to}], kiên nhẫn tích lũy ưu thế thế trận.`,
    `Tái cơ cấu lực lượng: {ACTOR} điều ${pieceLabel} bằng ${playedMove.san} sang [${playedMove.to}], giữ thế chủ động hài hòa giữa công và thủ.`,
  ];
  return {
    motif: 'positional',
    speechActorVi: maneuverVariants[plyNumber % maneuverVariants.length],
  };
}

export function buildCoachMoveNarrative(params: {
  playedMove: Move;
  beforeChess?: Chess;
  afterChess: Chess;
  quality: MoveQuality;
  bestMoveSan: string;
  cpLoss: number;
  matDiffPov: number;
  sacrifice: GenuineSacrifice | null;
  punishmentUci?: string | null;
}): {
  motif: TacticalMotif;
  coachSpeechActorVi: string;
  coachSpeechVi: string;
  highlightSquares: string[];
} {
  const {
    playedMove,
    beforeChess,
    afterChess,
    quality,
    bestMoveSan,
    cpLoss,
    matDiffPov,
    sacrifice,
    punishmentUci,
  } = params;
  const side = playedMove.color;
  const hangingAfter = findHangingPieces(afterChess, side);
  const isCheckmate = afterChess.isCheckmate();
  const isCheck = afterChess.inCheck();
  const pieceLabel = PIECE_NAME_VI[playedMove.piece];
  const highlights: Square[] = [playedMove.to];

  const isErrorQuality =
    quality === 'blunder' ||
    quality === 'mistake' ||
    quality === 'miss' ||
    quality === 'inaccuracy';
  const punishmentInfo = isErrorQuality
    ? describePunishmentConsequenceVi(afterChess, punishmentUci)
    : { clauseVi: null, punishmentMove: null };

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
      const hungPiece = afterChess.get(targetSq);
      const hungLabel = hungPiece ? PIECE_NAME_VI[hungPiece.type] : 'quân';
      if (punishmentInfo.punishmentMove && punishmentInfo.punishmentMove.to === targetSq) {
        coachSpeechActorVi = `Sai lầm nghiêm trọng! Sau ${playedMove.san} của {actor}, ${hungLabel} ở [${targetSq}] bị bỏ không để đối phương khai thác ngay bằng ${punishmentInfo.punishmentMove.san}. Nước an toàn hơn là ${bestMoveSan}.`;
      } else if (punishmentInfo.clauseVi) {
        coachSpeechActorVi = `Sai lầm nghiêm trọng! Sau ${playedMove.san} của {actor} (${punishmentInfo.clauseVi}), ${hungLabel} ở [${targetSq}] bị bỏ không. Nước an toàn hơn là ${bestMoveSan}.`;
      } else {
        coachSpeechActorVi = `Sai lầm nghiêm trọng! Sau ${playedMove.san} của {actor}, ${hungLabel} ở [${targetSq}] bị bỏ không. Nước an toàn hơn là ${bestMoveSan}.`;
      }
    } else {
      motif = 'blunder_drop';
      const lossPawns = Math.min(15, cpLoss / 100).toFixed(1);
      if (punishmentInfo.clauseVi) {
        coachSpeechActorVi = `Sai lầm nghiêm trọng! Nước ${playedMove.san} khiến {actor} đánh rơi lợi thế lớn (−${lossPawns} điểm), ${punishmentInfo.clauseVi}. Nước an toàn hơn là ${bestMoveSan}.`;
      } else {
        coachSpeechActorVi = `Sai lầm nghiêm trọng! Nước ${playedMove.san} khiến {actor} đánh rơi lợi thế lớn (−${lossPawns} điểm). {ACTOR} nên đi ${bestMoveSan}.`;
      }
    }
  } else if (quality === 'miss') {
    motif = 'blunder_drop';
    if (punishmentInfo.clauseVi) {
      coachSpeechActorVi = `Đáng tiếc! {ACTOR} đi ${playedMove.san} (${punishmentInfo.clauseVi}) và bỏ lỡ cơ hội tung đòn ${bestMoveSan} để giành ưu thế rõ rệt.`;
    } else {
      coachSpeechActorVi = `Đáng tiếc! {ACTOR} đi ${playedMove.san} và bỏ lỡ cơ hội tung đòn ${bestMoveSan} để giành ưu thế rõ rệt.`;
    }
  } else if (quality === 'mistake') {
    if (hangingAfter.length > 0) {
      motif = 'hanging_piece';
      const targetSq = hangingAfter[0];
      highlights.push(targetSq);
      const hungPiece = afterChess.get(targetSq);
      const hungLabel = hungPiece ? PIECE_NAME_VI[hungPiece.type] : 'quân';
      if (punishmentInfo.punishmentMove && punishmentInfo.punishmentMove.to === targetSq) {
        coachSpeechActorVi = `Sai lầm! Nước ${playedMove.san} của {actor} làm ${hungLabel} ở [${targetSq}] không ai bảo vệ, để đối phương khai thác ngay bằng ${punishmentInfo.punishmentMove.san}. Nên cân nhắc ${bestMoveSan}.`;
      } else if (punishmentInfo.clauseVi) {
        coachSpeechActorVi = `Sai lầm! Nước ${playedMove.san} của {actor} (${punishmentInfo.clauseVi}) làm ${hungLabel} ở [${targetSq}] không ai bảo vệ. Nên cân nhắc ${bestMoveSan}.`;
      } else {
        coachSpeechActorVi = `Sai lầm! Nước ${playedMove.san} của {actor} làm ${hungLabel} ở [${targetSq}] không ai bảo vệ. Nên cân nhắc ${bestMoveSan}.`;
      }
    } else {
      motif = 'blunder_drop';
      const lossPawns = Math.min(12, cpLoss / 100).toFixed(1);
      if (punishmentInfo.clauseVi) {
        coachSpeechActorVi = `Sai lầm! Nước ${playedMove.san} làm {actor} suy giảm thế trận (−${lossPawns} điểm), ${punishmentInfo.clauseVi}. Nước tốt hơn là ${bestMoveSan}.`;
      } else {
        coachSpeechActorVi = `Sai lầm! Nước ${playedMove.san} làm {actor} suy giảm thế trận (−${lossPawns} điểm). Nước tốt hơn là ${bestMoveSan}.`;
      }
    }
  } else if (quality === 'book') {
    motif = 'center_control';
    coachSpeechActorVi = `Đúng bài khai cuộc (${playedMove.san}): {actor} đưa ${pieceLabel} lên [${playedMove.to}] giúp giữ trung tâm và mở quân nhanh.`;
  } else if (
    playedMove.piece === 'q' &&
    afterChess.moveNumber() <= 5 &&
    quality !== 'best' &&
    quality !== 'excellent'
  ) {
    motif = 'early_queen';
    coachSpeechActorVi = `Lưu ý: {ACTOR} đưa Hậu ra sớm (${playedMove.san}) dễ bị Mã hoặc Tượng đối phương đuổi mất nhịp.`;
  } else if (quality === 'inaccuracy') {
    motif = 'development';
    if (punishmentInfo.clauseVi) {
      coachSpeechActorVi = `Nước ${playedMove.san} của {actor} hơi chậm nhịp; nước này ${punishmentInfo.clauseVi}. Nước tốt hơn là ${bestMoveSan}.`;
    } else {
      coachSpeechActorVi = `Nước ${playedMove.san} của {actor} hơi chậm nhịp; Nước tốt hơn là ${bestMoveSan} để tạo sức ép chủ động hơn.`;
    }
  } else if (playedMove.flags.includes('k') || playedMove.flags.includes('q')) {
    motif = 'king_safety';
    coachSpeechActorVi = `Rất tốt! {ACTOR} nhập thành (${playedMove.san}) giúp giấu Vua an toàn và đưa Xe ra trận.`;
  } else if (playedMove.captured && matDiffPov >= 100) {
    motif = 'material_gain';
    coachSpeechActorVi = `Chính xác! {ACTOR} đi ${playedMove.san} ăn hơn quân và gia tăng ưu thế.`;
  } else if (isCheck) {
    motif = 'fork';
    coachSpeechActorVi = `Nước chiếu ${playedMove.san} buộc Vua đối phương phải đỡ, giúp {actor} giữ quyền chủ động.`;
  } else {
    const smart = buildSmartPositionalMoveNarrative({
      playedMove,
      beforeChess,
      afterChess,
    });
    motif = smart.motif;
    coachSpeechActorVi = smart.speechActorVi;
    if (smart.extraSquare) {
      highlights.push(smart.extraSquare);
    }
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
  maxThinkMs?: number,
): CoachMoveAnalysis | null {
  const beforeRef = new Chess(fenBefore);
  const afterChess = new Chess(fenBefore);
  const side = afterChess.turn();

  const ranked = rankMoves(fenBefore, 2, maxThinkMs);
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

  const localPunishmentUci =
    quality === 'blunder' ||
    quality === 'mistake' ||
    quality === 'miss' ||
    quality === 'inaccuracy'
      ? (rankMoves(afterChess.fen(), 1)[0]?.uci ?? null)
      : null;

  const narrative = buildCoachMoveNarrative({
    playedMove,
    beforeChess: beforeRef,
    afterChess,
    quality,
    bestMoveSan,
    cpLoss,
    matDiffPov,
    sacrifice: quality === 'brilliant' ? verifiedSacrifice : null,
    punishmentUci: localPunishmentUci,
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
