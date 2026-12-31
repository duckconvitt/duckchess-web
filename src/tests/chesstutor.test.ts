import { describe, expect, it } from 'vitest';
import { Chess, type Square } from 'chess.js';
import {
  applyUciMove,
  getCompanionRookCastleMove,
  getLegalTargetsFromSquare,
  getPremoveTargetsFromSquare,
  normalizeCastleTargetSquare,
  normalizePremoveTargetSquare,
} from '@/core/chess/boardUtils';
import {
  analyzeFullGamePgn,
  analyzeFullGamePgnWithStockfish,
  analyzeSingleMoveWithStockfish,
  countPgnFullMovesFast,
  fetchUserHistoryFirstPage,
  fetchUserHistoryNextPage,
  importSingleChessGameLink,
  SAMPLE_PGN_GAMES,
} from '@/core/chesscom/chessComService';
import {
  analyzeSingleMoveWithCoach,
  shouldCommentateLiveMatchMove,
} from '@/core/coach/coachCommentary';
import {
  buildAdventureMapProgression,
  resolveActiveFrontierNodeIndex,
} from '@/core/curriculum/mapProgression';
import {
  computeContinuousAttemptScore,
  computeEloPlacementResult,
  createInitialEloCatState,
  ELO_TEST_TOTAL_QUESTIONS,
  pickNextAdaptiveQuestion,
  pickNextCatQuestion,
  resolveQuestionPillar,
  updateEloCatState,
  updateRunningEloEstimate,
} from '@/core/elo/adaptiveElo';
import { chooseBotMove, evaluatePositionBalancedCp } from '@/core/engine/localEngine';
import { shutdownStockfishAdapter } from '@/core/engine/stockfishAdapter';
import { CURRICULUM_STAGES, findLessonById } from '@/data/curriculum';
import { ELO_QUESTIONS } from '@/data/eloQuestions';
import {
  matchKnownPlayerSide,
  resolvePerspectiveCoachSpeech,
  STORAGE_KEYS,
} from '@/shared/constants';
import * as sharedConstantsMod from '@/shared/constants';
import {
  apiFetchMatchHistory,
  apiRecordMatch,
  clearAllClientSessionStorage,
  getStoredSessionToken,
} from '@/services/duckchessApi';
import {
  cleanTextForVietnameseSpeech,
  isSpeechPlaying,
  speakVietnamese,
  stopSpeech,
} from '@/utils/speech';

const SQUARE_RE = /^[a-h][1-8]$/;

const CHECKMATE_LESSON_IDS = [
  's0-l5',
  's0-l6',
  's0-l7',
  's1-l5',
  's3-l2',
  's5-l1',
  's5-l2',
  's5-l3',
  's5-l4',
  's5-l5',
  's5-l7',
  's7-l7',
] as const;

export const BANNED_FOREIGN_JARGON_RE =
  /(\bCPR\b|\bCapture\b|\bProtect\b|\bRun\b|Légal|Lega|Kermuy|Stappenmethode|Steps Method|\bStep\s*\d|En Passant|Ladder Mate|Back[- ]Rank|Scholar|Damiano|Capablanca|Fundamentals|Skewer|\bPin\b|Removing the Guard|Polgar|Deflection|Decoy|Attraction|Interference|Novotny|Windmill|Torre|Lasker|Noah|Zwischenzug|Modern Chess|Lichess|Giuoco|Piano|Ruy Lopez|Spanish Opening|Morphy|Queen['’]s Gambit|Gambit|London|Sicilian|Sicily|Najdorf|Caro-Kann|Advance Variation|Fried Liver|Polerio|Two Knights|Renaud|Kahn|Checkmate|Philidor|Smothered|Anastasia|Arabian|Ả Rập|Boden|Opera|Greek Gift|Epaulette|Nimzowitsch|My System|Pig on the 7th|Yusupov|Outpost|Carlsbad|Minority Attack|Pawn Breakthrough|Breakthrough|Petrosian|Dvoretsky|Endgame Manual|Rule of the Square|Opposition|Trebuchet|Zugzwang|Lucena|Tarrasch|Silman|\btempo\b|\(1[4-9]\d{2}\)|\b(?:1497|1777|1853|1858|1925)\b)/i;

describe('ChessTutor Data Integrity (8-Stage Curriculum & Elo Questions)', () => {
  it('all Elo test questions have valid FENs and legal solution moves', () => {
    expect(ELO_QUESTIONS.length).toBeGreaterThanOrEqual(12);
    for (const q of ELO_QUESTIONS) {
      const chess = new Chess(q.fen);
      expect(q.solutionUci.length).toBeGreaterThan(0);
      for (const uci of q.solutionUci) {
        const clone = new Chess(chess.fen());
        const moved = applyUciMove(clone, uci);
        expect(moved, `Illegal solution ${uci} in ${q.id}`).not.toBeNull();
      }
    }
  });

  it('has authoritative 8-stage × 7-lesson = 56 lessons, >=74 steps, sourceRefs, conceptTags and free progression', () => {
    expect(CURRICULUM_STAGES.length).toBe(8);

    const totalLessons = CURRICULUM_STAGES.reduce((acc, s) => acc + s.lessons.length, 0);
    expect(totalLessons).toBe(56);

    const totalSteps = CURRICULUM_STAGES.reduce(
      (acc, s) => acc + s.lessons.reduce((lAcc, l) => lAcc + l.steps.length, 0),
      0,
    );
    expect(totalSteps).toBeGreaterThanOrEqual(74);

    let prevBossElo = 0;
    for (const [idx, stage] of CURRICULUM_STAGES.entries()) {
      expect(stage.id).toBe(`stage-${idx}`);
      expect(stage.order).toBe(idx);
      expect(stage.lessons.length).toBe(7);
      expect(stage.sourceRef?.trim().length).toBeGreaterThan(0);
      expect(stage.conceptTags?.length ?? 0).toBeGreaterThanOrEqual(2);
      expect(stage.boss.elo).toBeGreaterThan(prevBossElo);
      prevBossElo = stage.boss.elo;

      for (const [lIdx, lesson] of stage.lessons.entries()) {
        expect(lesson.stageId).toBe(stage.id);
        expect(lesson.order).toBe(lIdx + 1);
        expect(lesson.sourceRef?.trim().length).toBeGreaterThan(0);
        expect(lesson.conceptTags?.length ?? 0).toBeGreaterThanOrEqual(2);
        if (idx <= 1 || lIdx < 2) {
          expect(lesson.isFree, `${lesson.id} should be free`).toBe(true);
        }
      }
    }
  });

  it('all curriculum steps have valid FENs, matching orientation, legal moves/arrows/replies and valid highlight squares', () => {
    for (const stage of CURRICULUM_STAGES) {
      for (const lesson of stage.lessons) {
        expect(lesson.steps.length).toBeGreaterThan(0);
        for (const step of lesson.steps) {
          const baseChess = new Chess(step.fen);
          const expectedOrientation = baseChess.turn() === 'w' ? 'white' : 'black';
          expect(step.orientation, `Orientation mismatch in ${step.id}`).toBe(expectedOrientation);

          expect(step.expectedMovesUci.length).toBeGreaterThan(0);
          for (const uci of step.expectedMovesUci) {
            const clone = new Chess(baseChess.fen());
            const moved = applyUciMove(clone, uci);
            expect(moved, `Illegal expected move ${uci} in ${step.id}`).not.toBeNull();

            if (step.opponentReplyUci && uci === step.expectedMovesUci[0]) {
              const reply = applyUciMove(clone, step.opponentReplyUci);
              expect(
                reply,
                `Illegal opponent reply ${step.opponentReplyUci} in ${step.id}`,
              ).not.toBeNull();
            }
          }

          if (step.arrowUci) {
            const arrowClone = new Chess(baseChess.fen());
            const arrowMoved = applyUciMove(arrowClone, step.arrowUci);
            expect(arrowMoved, `Illegal arrowUci ${step.arrowUci} in ${step.id}`).not.toBeNull();
            expect(
              step.expectedMovesUci.includes(step.arrowUci),
              `arrowUci ${step.arrowUci} should be in expectedMovesUci in ${step.id}`,
            ).toBe(true);
          }

          if (step.highlightSquares) {
            for (const sq of step.highlightSquares) {
              expect(sq, `Invalid highlight square ${sq} in ${step.id}`).toMatch(SQUARE_RE);
            }
          }
        }
      }
    }
  });

  it('Multi-step FEN Continuity Proof: consecutive steps match exact board state + active turn', () => {
    let multiStepLessonCount = 0;

    for (const stage of CURRICULUM_STAGES) {
      for (const lesson of stage.lessons) {
        if (lesson.steps.length <= 1) continue;
        multiStepLessonCount += 1;

        for (let i = 0; i < lesson.steps.length - 1; i += 1) {
          const curr = lesson.steps[i];
          const next = lesson.steps[i + 1];

          const chess = new Chess(curr.fen);
          const playerMove = applyUciMove(chess, curr.expectedMovesUci[0]);
          expect(playerMove, `Continuity: illegal move in ${curr.id}`).not.toBeNull();

          if (curr.opponentReplyUci) {
            const oppMove = applyUciMove(chess, curr.opponentReplyUci);
            expect(oppMove, `Continuity: illegal reply in ${curr.id}`).not.toBeNull();
          }

          const actualPlacementAndTurn = chess.fen().split(' ').slice(0, 2).join(' ');
          const expectedPlacementAndTurn = next.fen.split(' ').slice(0, 2).join(' ');
          expect(
            actualPlacementAndTurn,
            `Continuity break between ${curr.id} and ${next.id}`,
          ).toBe(expectedPlacementAndTurn);
        }
      }
    }

    expect(multiStepLessonCount).toBeGreaterThanOrEqual(20);
  });

  it('Checkmate Proof: all 12 explicit checkmate lessons end in true chess.isCheckmate()', () => {
    for (const lessonId of CHECKMATE_LESSON_IDS) {
      const found = findLessonById(lessonId);
      expect(found, `Missing checkmate lesson ${lessonId}`).not.toBeNull();

      const steps = found!.lesson.steps;
      const finalStep = steps[steps.length - 1];
      const chess = new Chess(finalStep.fen);
      const mateMove = applyUciMove(chess, finalStep.expectedMovesUci[0]);
      expect(mateMove, `Illegal mating move in ${lessonId}`).not.toBeNull();
      expect(
        chess.isCheckmate(),
        `Lesson ${lessonId} (${finalStep.id}) did NOT result in checkmate! Resulting FEN: ${chess.fen()}`,
      ).toBe(true);
    }
  });

  it('Pure-Vietnamese & Conciseness Gate: zero confusing foreign jargon/years and short direct sentences across all 56 lessons & 14 Elo questions', () => {
    for (const q of ELO_QUESTIONS) {
      const fields: Array<[string, string]> = [
        [`${q.id}.titleVi`, q.titleVi],
        [`${q.id}.promptVi`, q.promptVi],
        [`${q.id}.hintVi`, q.hintVi],
        [`${q.id}.explanationVi`, q.explanationVi],
      ];
      for (const [label, text] of fields) {
        expect(
          text,
          `Banned foreign jargon found in ${label}: "${text}"`,
        ).not.toMatch(BANNED_FOREIGN_JARGON_RE);
      }
      expect(q.promptVi.length, `${q.id}.promptVi too verbose`).toBeLessThanOrEqual(155);
      expect(q.explanationVi.length, `${q.id}.explanationVi too verbose`).toBeLessThanOrEqual(155);
    }

    for (const stage of CURRICULUM_STAGES) {
      const stageFields: Array<[string, string]> = [
        [`${stage.id}.titleVi`, stage.titleVi],
        [`${stage.id}.descriptionVi`, stage.descriptionVi],
        [`${stage.id}.sourceRef`, stage.sourceRef ?? ''],
        [`${stage.id}.conceptTags`, (stage.conceptTags ?? []).join(' | ')],
        [`${stage.id}.boss.nameVi`, stage.boss.nameVi],
        [`${stage.id}.boss.titleVi`, stage.boss.titleVi],
        [`${stage.id}.boss.introSpeechVi`, stage.boss.introSpeechVi],
        [`${stage.id}.boss.victorySpeechVi`, stage.boss.victorySpeechVi],
      ];
      for (const [label, text] of stageFields) {
        expect(
          text,
          `Banned foreign jargon found in ${label}: "${text}"`,
        ).not.toMatch(BANNED_FOREIGN_JARGON_RE);
      }

      for (const lesson of stage.lessons) {
        const lessonFields: Array<[string, string]> = [
          [`${lesson.id}.titleVi`, lesson.titleVi],
          [`${lesson.id}.subtitleVi`, lesson.subtitleVi],
          [`${lesson.id}.sourceRef`, lesson.sourceRef ?? ''],
          [`${lesson.id}.conceptTags`, (lesson.conceptTags ?? []).join(' | ')],
        ];
        for (const [label, text] of lessonFields) {
          expect(
            text,
            `Banned foreign jargon found in ${label}: "${text}"`,
          ).not.toMatch(BANNED_FOREIGN_JARGON_RE);
        }

        for (const step of lesson.steps) {
          const stepFields: Array<[string, string]> = [
            [`${step.id}.instructionVi`, step.instructionVi],
            [`${step.id}.hintVi`, step.hintVi],
            [`${step.id}.successFeedbackVi`, step.successFeedbackVi],
            [`${step.id}.wrongMoveFeedbackVi`, step.wrongMoveFeedbackVi],
          ];
          for (const [label, text] of stepFields) {
            expect(
              text,
              `Banned foreign jargon found in ${label}: "${text}"`,
            ).not.toMatch(BANNED_FOREIGN_JARGON_RE);
          }

          expect(
            step.instructionVi.length,
            `${step.id}.instructionVi too verbose (${step.instructionVi.length} chars): "${step.instructionVi}"`,
          ).toBeLessThanOrEqual(165);
          expect(
            step.hintVi.length,
            `${step.id}.hintVi too verbose (${step.hintVi.length} chars)`,
          ).toBeLessThanOrEqual(145);
          expect(
            step.successFeedbackVi.length,
            `${step.id}.successFeedbackVi too verbose (${step.successFeedbackVi.length} chars): "${step.successFeedbackVi}"`,
          ).toBeLessThanOrEqual(140);
          expect(
            step.wrongMoveFeedbackVi.length,
            `${step.id}.wrongMoveFeedbackVi too verbose (${step.wrongMoveFeedbackVi.length} chars)`,
          ).toBeLessThanOrEqual(135);
        }
      }
    }
  });

  it('Socratic No-Spoiler & 2-Step Progressive Hint Gate across all 56 lessons (90 steps)', () => {
    const MOVE_COMMAND_SPOILER_RE =
      /(?:hãy\s+)?(?:dùng|đưa|kéo|nhảy|đẩy|tiến|lùi|lấy|chuyển|di\s+chuyển|cho)\s+(?:quân\s+)?(?:Vua|Hậu|Xe|Tượng|Mã|Tốt)/i;

    for (const stage of CURRICULUM_STAGES) {
      for (const lesson of stage.lessons) {
        for (const step of lesson.steps) {
          const primaryUci = step.arrowUci ?? step.expectedMovesUci[0];
          const fromSq = primaryUci.slice(0, 2).toLowerCase();
          const toSq = primaryUci.slice(2, 4).toLowerCase();
          const board = new Chess(step.fen);
          const destOccupied = Boolean(board.get(toSq as Square));
          const toSqRe = new RegExp(`(\\[${toSq}\\]|\\b${toSq}\\b)`, 'i');
          const fromCommandRe = new RegExp(
            `(?:hãy\\s+)?(?:dùng|đưa|kéo|nhảy|đẩy|tiến|lùi|lấy)\\s+(?:quân\\s+)?(?:Vua|Hậu|Xe|Tượng|Mã|Tốt)[^.?!]*\\[${fromSq}\\]`,
            'i',
          );

          // 1. Initial instructionVi must prompt thinking (end with '?'), never command a piece move, and never leak an empty destination square
          expect(
            step.instructionVi.trim().endsWith('?'),
            `${step.id}.instructionVi should invite learner thinking with a question ('?'): "${step.instructionVi}"`,
          ).toBe(true);
          expect(
            step.instructionVi,
            `${step.id}.instructionVi spoils piece move command: "${step.instructionVi}"`,
          ).not.toMatch(MOVE_COMMAND_SPOILER_RE);
          if (!destOccupied) {
            expect(
              step.instructionVi,
              `${step.id}.instructionVi leaks empty destination square [${toSq}]: "${step.instructionVi}"`,
            ).not.toMatch(toSqRe);
          }

          // 2. Hint 1 (hintPieceVi) must exist, be pure Vietnamese, mention [fromSq], and NEVER leak [toSq]
          expect(
            Boolean(step.hintPieceVi && step.hintPieceVi.trim().length >= 8),
            `${step.id}.hintPieceVi missing`,
          ).toBe(true);
          const h1 = step.hintPieceVi!;
          expect(h1.length, `${step.id}.hintPieceVi too long`).toBeLessThanOrEqual(80);
          expect(h1, `${step.id}.hintPieceVi banned jargon`).not.toMatch(BANNED_FOREIGN_JARGON_RE);
          expect(
            h1.toLowerCase().includes(`[${fromSq}]`),
            `${step.id}.hintPieceVi must reference [${fromSq}]: "${h1}"`,
          ).toBe(true);
          if (toSq !== fromSq) {
            expect(
              h1,
              `${step.id}.hintPieceVi must NOT leak destination [${toSq}]: "${h1}"`,
            ).not.toMatch(toSqRe);
          }

          // 3. Hint 2 (hintVi) must reference destination [toSq] and explain the move clearly
          expect(
            step.hintVi.toLowerCase().includes(`[${toSq}]`),
            `${step.id}.hintVi should reference destination [${toSq}]: "${step.hintVi}"`,
          ).toBe(true);

          // 4. wrongMoveFeedbackVi must nudge without spoiling empty destination [toSq] or commanding [fromSq]
          expect(
            step.wrongMoveFeedbackVi,
            `${step.id}.wrongMoveFeedbackVi spoils piece command on [${fromSq}]: "${step.wrongMoveFeedbackVi}"`,
          ).not.toMatch(fromCommandRe);
          if (!destOccupied) {
            expect(
              step.wrongMoveFeedbackVi,
              `${step.id}.wrongMoveFeedbackVi leaks empty destination [${toSq}]: "${step.wrongMoveFeedbackVi}"`,
            ).not.toMatch(toSqRe);
          }
        }
      }
    }
  });
});

describe('Castling Normalization, Targets & Companion Rook Helpers', () => {
  it('supports White & Black O-O and O-O-O via King-onto-Rook gesture and reports castleRookTargets', () => {
    const whiteChess = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const whiteTargets = getLegalTargetsFromSquare(whiteChess, 'e1');
    expect(whiteTargets.emptyTargets.has('g1')).toBe(true);
    expect(whiteTargets.emptyTargets.has('c1')).toBe(true);
    expect(whiteTargets.castleRookTargets.has('h1')).toBe(true);
    expect(whiteTargets.castleRookTargets.has('a1')).toBe(true);

    expect(normalizeCastleTargetSquare(whiteChess, 'e1', 'h1')).toBe('g1');
    expect(normalizeCastleTargetSquare(whiteChess, 'e1', 'a1')).toBe('c1');
    expect(normalizeCastleTargetSquare(whiteChess, 'e1', 'f1')).toBe('f1');

    const blackChess = new Chess('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1');
    const blackTargets = getLegalTargetsFromSquare(blackChess, 'e8');
    expect(blackTargets.emptyTargets.has('g8')).toBe(true);
    expect(blackTargets.emptyTargets.has('c8')).toBe(true);
    expect(blackTargets.castleRookTargets.has('h8')).toBe(true);
    expect(blackTargets.castleRookTargets.has('a8')).toBe(true);

    expect(normalizeCastleTargetSquare(blackChess, 'e8', 'h8')).toBe('g8');
    expect(normalizeCastleTargetSquare(blackChess, 'e8', 'a8')).toBe('c8');
  });

  it('rejects King-onto-Rook castling when blocked, through check, or castling rights are lost', () => {
    // Blocked on f1 (kingside) and d1 (queenside)
    const blocked = new Chess('r3k2r/8/8/8/8/8/8/R2QKBNR w KQkq - 0 1');
    expect(getLegalTargetsFromSquare(blocked, 'e1').castleRookTargets.size).toBe(0);
    expect(normalizeCastleTargetSquare(blocked, 'e1', 'h1')).toBe('h1');
    expect(normalizeCastleTargetSquare(blocked, 'e1', 'a1')).toBe('a1');

    // Castling through check on f1 (Black Rook on f8 attacks f1)
    const throughCheck = new Chess('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    const tcTargets = getLegalTargetsFromSquare(throughCheck, 'e1');
    expect(tcTargets.castleRookTargets.has('h1')).toBe(false);
    expect(tcTargets.castleRookTargets.has('a1')).toBe(true);
    expect(normalizeCastleTargetSquare(throughCheck, 'e1', 'h1')).toBe('h1');
    expect(normalizeCastleTargetSquare(throughCheck, 'e1', 'a1')).toBe('c1');

    // Lost castling rights in FEN
    const noRights = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w - - 0 1');
    expect(getLegalTargetsFromSquare(noRights, 'e1').castleRookTargets.size).toBe(0);
    expect(normalizeCastleTargetSquare(noRights, 'e1', 'h1')).toBe('h1');
    expect(normalizeCastleTargetSquare(noRights, 'e1', 'a1')).toBe('a1');
  });

  it('returns exact companion rook move for all 4 standard castling moves and null otherwise', () => {
    expect(getCompanionRookCastleMove('e1', 'g1')).toEqual({ rookFrom: 'h1', rookTo: 'f1' });
    expect(getCompanionRookCastleMove('e1', 'c1')).toEqual({ rookFrom: 'a1', rookTo: 'd1' });
    expect(getCompanionRookCastleMove('e8', 'g8')).toEqual({ rookFrom: 'h8', rookTo: 'f8' });
    expect(getCompanionRookCastleMove('e8', 'c8')).toEqual({ rookFrom: 'a8', rookTo: 'd8' });
    expect(getCompanionRookCastleMove('e1', 'f1')).toBeNull();
    expect(getCompanionRookCastleMove('d1', 'd8')).toBeNull();
  });
});

describe('Premove Geometry, Normalization & Execution Legality', () => {
  it('computes geometric premove targets for Pawns, Knights, sliding pieces through blockers, and castling Kings', () => {
    // Black to move — White queues premoves
    const fen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R b KQkq - 0 1';

    // White Pawn on e2: 1-step (e3), 2-step (e4), AND empty diagonal pre-captures (d3, f3)
    const pawnTargets = getPremoveTargetsFromSquare(fen, 'e2', 'w');
    expect(pawnTargets.has('e3')).toBe(true);
    expect(pawnTargets.has('e4')).toBe(true);
    expect(pawnTargets.has('d3')).toBe(true);
    expect(pawnTargets.has('f3')).toBe(true);
    expect(pawnTargets.has('e5')).toBe(false);

    // White Rook on a1: slides through its own a2 pawn up the entire a-file
    const rookTargets = getPremoveTargetsFromSquare(fen, 'a1', 'w');
    expect(rookTargets.has('a8')).toBe(true);
    expect(rookTargets.has('h1')).toBe(true);
    expect(rookTargets.has('b2')).toBe(false);

    // White King on e1: includes both 2-square (g1, c1) AND King-onto-Rook (h1, a1) castling targets
    const kingTargets = getPremoveTargetsFromSquare(fen, 'e1', 'w');
    expect(kingTargets.has('g1')).toBe(true);
    expect(kingTargets.has('h1')).toBe(true);
    expect(kingTargets.has('c1')).toBe(true);
    expect(kingTargets.has('a1')).toBe(true);

    // Knight & Bishop premoves in starting position
    const startBlackTurn = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const knightTargets = getPremoveTargetsFromSquare(startBlackTurn, 'g1', 'w');
    expect(knightTargets.has('f3')).toBe(true);
    expect(knightTargets.has('h3')).toBe(true);
    expect(knightTargets.has('e2')).toBe(true); // can premove onto own pawn square in case it moves/gets captured

    const bishopTargets = getPremoveTargetsFromSquare(startBlackTurn, 'c1', 'w');
    expect(bishopTargets.has('h6')).toBe(true); // slides past d2 pawn
    expect(bishopTargets.has('a3')).toBe(true); // slides past b2 pawn
  });

  it('normalizes King-onto-Rook premoves and validates execution after opponent move (legal vs illegal after check)', () => {
    const fenWithRights = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R b KQkq - 0 1';
    expect(normalizePremoveTargetSquare(fenWithRights, 'w', 'e1', 'h1')).toBe('g1');
    expect(normalizePremoveTargetSquare(fenWithRights, 'w', 'e1', 'a1')).toBe('c1');
    expect(normalizePremoveTargetSquare(fenWithRights, 'b', 'e8', 'h8')).toBe('g8');
    expect(normalizePremoveTargetSquare(fenWithRights, 'b', 'e8', 'a8')).toBe('c8');

    const fenNoRights = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R b - - 0 1';
    expect(normalizePremoveTargetSquare(fenNoRights, 'w', 'e1', 'h1')).toBe('h1');

    // Scenario A: White pre-queues diagonal pre-capture e4xd5; Black plays d7-d5 => premove executes legally!
    const preFenA = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const queuedMoveA = { from: 'e4' as Square, to: 'd5' as Square };
    expect(getPremoveTargetsFromSquare(preFenA, queuedMoveA.from, 'w').has(queuedMoveA.to)).toBe(true);
    const afterBlackA = new Chess(preFenA);
    expect(applyUciMove(afterBlackA, 'd7d5')).not.toBeNull();
    expect(applyUciMove(afterBlackA, `${queuedMoveA.from}${queuedMoveA.to}`)).not.toBeNull();

    // Scenario B: White pre-queues e1->h1 (normalized to e1->g1), but Black delivers check Qe4+ => premove MUST fail legality!
    const preFenB = '4k2r/8/8/8/4q3/8/8/4K2R b Kk - 0 1';
    const normDest = normalizePremoveTargetSquare(preFenB, 'w', 'e1', 'h1');
    expect(normDest).toBe('g1');
    const afterBlackCheck = new Chess(preFenB);
    expect(applyUciMove(afterBlackCheck, 'e4e2')).not.toBeNull(); // Qe2+ checks Ke1!
    expect(afterBlackCheck.inCheck()).toBe(true);
    expect(applyUciMove(afterBlackCheck, `e1${normDest}`)).toBeNull();
  });
});

describe('Adaptive Elo Placement Engine', () => {
  it('places beginner who misses all questions at Stage 0 (~400-500 Elo)', () => {
    let elo = 800;
    const answered = new Set<string>();
    const records = [];
    for (let i = 0; i < 6; i += 1) {
      const q = pickNextAdaptiveQuestion(ELO_QUESTIONS, answered, elo)!;
      answered.add(q.id);
      elo = updateRunningEloEstimate(elo, q.difficultyElo, false, i);
      records.push({
        questionId: q.id,
        difficultyElo: q.difficultyElo,
        category: q.category,
        isCorrect: false,
        skipped: false,
      });
    }
    const result = computeEloPlacementResult(records, elo);
    expect(result.estimatedElo).toBeLessThanOrEqual(520);
    expect(result.recommendedStageId).toBe('stage-0');
    expect(result.unlockedStageIds).toContain('stage-0');
  });

  it('places strong player who solves all 6 questions at advanced stage (>= 1200 Elo)', () => {
    let elo = 800;
    const answered = new Set<string>();
    const records = [];
    for (let i = 0; i < 6; i += 1) {
      const q = pickNextAdaptiveQuestion(ELO_QUESTIONS, answered, elo)!;
      answered.add(q.id);
      elo = updateRunningEloEstimate(elo, q.difficultyElo, true, i);
      records.push({
        questionId: q.id,
        difficultyElo: q.difficultyElo,
        category: q.category,
        isCorrect: true,
        skipped: false,
      });
    }
    const result = computeEloPlacementResult(records, elo);
    expect(result.estimatedElo).toBeGreaterThanOrEqual(1200);
    expect(result.unlockedStageIds.length).toBeGreaterThanOrEqual(4);
  });

  it('validates 48-item 5-pillar calibrated bank, multi-step 2-move sequences, and non-spoiler prompts', () => {
    expect(ELO_QUESTIONS.length).toBeGreaterThanOrEqual(45);
    const pillarCounts: Record<string, number> = {
      rulesSafety: 0,
      tactics: 0,
      opening: 0,
      strategy: 0,
      endgame: 0,
    };
    let multiStepCount = 0;

    for (const q of ELO_QUESTIONS) {
      const pillar = resolveQuestionPillar(q);
      pillarCounts[pillar] = (pillarCounts[pillar] ?? 0) + 1;
      expect(q.promptVi.trim().endsWith('?'), `${q.id}.promptVi must end with '?'`).toBe(true);
      expect(Boolean(q.hintPieceVi && q.hintPieceVi.length >= 8), `${q.id}.hintPieceVi missing`).toBe(true);

      if (q.opponentReplyUci && q.secondSolutionUci?.length) {
        multiStepCount += 1;
        const board = new Chess(q.fen);
        expect(applyUciMove(board, q.solutionUci[0]), `Step 1 illegal in ${q.id}`).not.toBeNull();
        expect(applyUciMove(board, q.opponentReplyUci), `Reply illegal in ${q.id}`).not.toBeNull();
        for (const uci2 of q.secondSolutionUci) {
          const clone2 = new Chess(board.fen());
          expect(applyUciMove(clone2, uci2), `Step 2 ${uci2} illegal in ${q.id}`).not.toBeNull();
        }
        expect(q.secondPromptVi, `${q.id}.secondPromptVi banned jargon`).not.toMatch(
          BANNED_FOREIGN_JARGON_RE,
        );
        expect(q.secondHintVi, `${q.id}.secondHintVi banned jargon`).not.toMatch(
          BANNED_FOREIGN_JARGON_RE,
        );
      }
    }

    for (const [p, count] of Object.entries(pillarCounts)) {
      expect(count, `Pillar ${p} has too few calibrated questions`).toBeGreaterThanOrEqual(8);
    }
    expect(multiStepCount).toBeGreaterThanOrEqual(6);
  });

  it('proves Bayesian Glicko CAT convergence, Hint-2 anti-inflation, 5-pillar coverage & retake freshness', () => {
    // 1. Absolute beginner (0/10) from ANY prior (even 'club' 1350!) converges into Stage 0 (<= 450 Elo)
    for (const anchor of ['newcomer', 'casual', 'intermediate', 'club'] as const) {
      let state = createInitialEloCatState(anchor);
      const answered = new Set<string>();
      const pillarCounts: Record<string, number> = {};
      const records = [];

      for (let i = 0; i < ELO_TEST_TOTAL_QUESTIONS; i += 1) {
        const q = pickNextCatQuestion({
          bank: ELO_QUESTIONS,
          answeredIds: answered,
          mu: state.mu,
          pillarCounts,
        })!;
        answered.add(q.id);
        const p = resolveQuestionPillar(q);
        pillarCounts[p] = (pillarCounts[p] ?? 0) + 1;
        const attempt = computeContinuousAttemptScore({
          solved: false,
          skipped: true,
          triesUsed: 0,
          hintLevelUsed: 0,
        });
        const { nextState, expectedScore } = updateEloCatState(state, q, {
          score: attempt.score,
          hintLevelUsed: 0,
        });
        state = nextState;
        records.push({
          questionId: q.id,
          difficultyElo: q.difficultyElo,
          category: q.category,
          pillar: p,
          isCorrect: false,
          skipped: true,
          score: attempt.score,
          expectedScore,
        });
      }

      const res = computeEloPlacementResult(records, state.mu, state.rd);
      expect(res.estimatedElo, `Beginner from ${anchor} did not converge to Stage 0`).toBeLessThanOrEqual(445);
      expect(res.recommendedStageId).toBe('stage-0');
    }

    // 2. Anti-Hint-2-Abuse Proof: spamming Hint 2 (arrow revealed) NEVER raises mu on any step
    let hintState = createInitialEloCatState('casual');
    const hintAnswered = new Set<string>();
    for (let i = 0; i < ELO_TEST_TOTAL_QUESTIONS; i += 1) {
      const q = pickNextCatQuestion({
        bank: ELO_QUESTIONS,
        answeredIds: hintAnswered,
        mu: hintState.mu,
      })!;
      hintAnswered.add(q.id);
      const attempt = computeContinuousAttemptScore({
        solved: true,
        skipped: false,
        triesUsed: 1,
        hintLevelUsed: 2,
      });
      const { nextState } = updateEloCatState(hintState, q, {
        score: attempt.score,
        hintLevelUsed: 2,
      });
      expect(nextState.mu).toBeLessThanOrEqual(hintState.mu);
      hintState = nextState;
    }
    expect(hintState.mu).toBeLessThan(500);

    // 3. Strong Master (10/10 clean 1st-try) converges >= 1550 Elo with RD <= 75, covers all 5 pillars, and retake avoids repeats
    let masterState = createInitialEloCatState('casual');
    const firstRunIds = new Set<string>();
    const masterPillars: Record<string, number> = {};
    const masterRecords = [];

    for (let i = 0; i < ELO_TEST_TOTAL_QUESTIONS; i += 1) {
      const q = pickNextCatQuestion({
        bank: ELO_QUESTIONS,
        answeredIds: firstRunIds,
        mu: masterState.mu,
        pillarCounts: masterPillars,
      })!;
      firstRunIds.add(q.id);
      const p = resolveQuestionPillar(q);
      masterPillars[p] = (masterPillars[p] ?? 0) + 1;
      const attempt = computeContinuousAttemptScore({
        solved: true,
        skipped: false,
        triesUsed: 1,
        hintLevelUsed: 0,
        solveTimeMs: 3500,
      });
      const { nextState, expectedScore } = updateEloCatState(masterState, q, {
        score: attempt.score,
        hintLevelUsed: 0,
        fastBonusElo: attempt.fastBonusElo,
      });
      masterState = nextState;
      masterRecords.push({
        questionId: q.id,
        difficultyElo: q.difficultyElo,
        category: q.category,
        pillar: p,
        isCorrect: true,
        skipped: false,
        score: attempt.score,
        expectedScore,
      });
    }

    const masterReport = computeEloPlacementResult(masterRecords, masterState.mu, masterState.rd);
    expect(masterReport.estimatedElo).toBeGreaterThanOrEqual(1550);
    expect(masterReport.ratingDeviation ?? 999).toBeLessThanOrEqual(75);
    expect(Object.keys(masterPillars).length).toBe(5);
    expect(masterReport.pillarScores).toBeDefined();
    expect(masterReport.actionPlanVi?.length).toBeGreaterThanOrEqual(3);

    // Retake session passing firstRunIds as recentSeenIds must select predominantly fresh questions
    const secondRunIds = new Set<string>();
    let overlapCount = 0;
    let retakeState = createInitialEloCatState('casual');
    const retakePillars: Record<string, number> = {};
    for (let i = 0; i < ELO_TEST_TOTAL_QUESTIONS; i += 1) {
      const q = pickNextCatQuestion({
        bank: ELO_QUESTIONS,
        answeredIds: secondRunIds,
        mu: retakeState.mu,
        pillarCounts: retakePillars,
        recentSeenIds: firstRunIds,
      })!;
      if (firstRunIds.has(q.id)) overlapCount += 1;
      secondRunIds.add(q.id);
      const p = resolveQuestionPillar(q);
      retakePillars[p] = (retakePillars[p] ?? 0) + 1;
      retakeState = updateEloCatState(retakeState, q, { score: 1, hintLevelUsed: 0 }).nextState;
    }
    expect(overlapCount).toBeLessThanOrEqual(2);
  });
});

describe('Local Engine, Game Doctor & License Key Edge Cases', () => {
  it('local bot chooses legal moves at 450 and 1350 Elo', () => {
    const startFen = new Chess().fen();
    const m1 = chooseBotMove(startFen, 450);
    const m2 = chooseBotMove(startFen, 1350);
    expect(m1).not.toBeNull();
    expect(m2).not.toBeNull();
  });

  it('analyzes sample PGN games accurately and rejects empty/invalid PGN', async () => {
    const report = analyzeFullGamePgn(SAMPLE_PGN_GAMES[0].pgn);
    expect(report.moves.length).toBe(7);
    expect(report.whiteAccuracy).toBeGreaterThan(50);
    expect(report.whiteQualityCounts).toBeDefined();
    expect(report.whiteEstimatedElo).toBeGreaterThanOrEqual(250);

    // Verify Chess.com TCN decoder + {[%clk ...]} PGN comment resilience on real game 143806733452
    // @ts-expect-error .mjs backend helper verified directly in Vitest
    const { decodeChessComTcnToPgn } = await import('../../backend/chessImport.mjs');
    const decodedPgn = decodeChessComTcnToPgn('mu0KdE1Tow9Ijr!VE25Q2V', {
      White: 'okesip1',
      Black: 'duckconvitn',
      WhiteElo: '389',
      BlackElo: '312',
      Result: '1-0',
    });
    const liveReport = analyzeFullGamePgn(decodedPgn, { perspectiveSide: 'b' });
    expect(liveReport.moves.length).toBe(11);
    expect(liveReport.whiteName).toBe('okesip1');
    expect(liveReport.blackName).toBe('duckconvitn');
    expect(liveReport.perspectiveSide).toBe('b');

    const clkAnnotatedPgn = `1. e4 {[%clk 0:09:59.1]} e5 {[%clk 0:09:58.4]} 2. Nf3 {[%clk 0:09:55.0]} Nc6 1-0`;
    const clkReport = analyzeFullGamePgn(clkAnnotatedPgn);
    expect(clkReport.moves.length).toBe(4);

    expect(() => analyzeFullGamePgn('   ')).toThrow();
    expect(() => analyzeFullGamePgn('not a valid pgn 123')).toThrow();
  });

  it('does not leak hardcoded VALID_PRO_KEYS in client constants bundle (100% free curriculum)', () => {
    expect('VALID_PRO_KEYS' in sharedConstantsMod).toBe(false);
  });

  it('Stockfish 19 NNUE + SEE/Win% V2 accurately detects 27...Rxf2+!! Brilliant sacrifice & player perspective in GUSCHINVIKTOR vs ontari111', async () => {
    // 1. Smart player side attribution (exact & >=4-char prefix handle matching across White & Black games)
    expect(matchKnownPlayerSide('GUSCHINVIKTOR', 'ontari111', ['ontar'])).toBe('b');
    expect(matchKnownPlayerSide('ontari111', 'GUSCHINVIKTOR', ['ontari'])).toBe('w');
    expect(matchKnownPlayerSide('okesip1', 'duckconvitn', ['duckconvitn'])).toBe('b');

    // 2. Full 58-ply real game GUSCHINVIKTOR (1842) vs ontari111 (1883) analyzed with Stockfish 19 NNUE
    const realGamePgn = `[Event "Live Chess"]
[Site "Chess.com"]
[White "GUSCHINVIKTOR"]
[Black "ontari111"]
[Result "0-1"]
[WhiteElo "1842"]
[BlackElo "1883"]

1. d4 {[%clk 0:04:54.6]} 1... Nf6 {[%clk 0:04:57.2]} 2. Bf4 {[%clk 0:04:52.6]} 2... e6 {[%clk 0:04:55.7]} 3. e3 {[%clk 0:04:50.7]} 3... d5 {[%clk 0:04:53.8]} 4. Nf3 {[%clk 0:04:48.4]} 4... c5 {[%clk 0:04:52.1]} 5. c3 {[%clk 0:04:14.9]} 5... Bd6 {[%clk 0:04:45.5]} 6. dxc5 {[%clk 0:04:13.2]} 6... Bxc5 {[%clk 0:04:43]} 7. Nbd2 {[%clk 0:04:04.5]} 7... O-O {[%clk 0:04:41.3]} 8. Bd3 {[%clk 0:04:01.8]} 8... Nc6 {[%clk 0:04:38.7]} 9. Qc2 {[%clk 0:03:59.8]} 9... Re8 {[%clk 0:04:36.3]} 10. Ne5 {[%clk 0:03:58]} 10... Bd6 {[%clk 0:04:23]} 11. Nxc6 {[%clk 0:03:54]} 11... bxc6 {[%clk 0:04:20.2]} 12. Bxd6 {[%clk 0:03:52]} 12... Qxd6 {[%clk 0:04:20.1]} 13. Nf3 {[%clk 0:03:46.6]} 13... e5 {[%clk 0:04:06.8]} 14. Be2 {[%clk 0:03:37.1]} 14... Bg4 {[%clk 0:03:55.4]} 15. h3 {[%clk 0:03:30.4]} 15... Bh5 {[%clk 0:03:53.2]} 16. O-O {[%clk 0:03:25.2]} 16... c5 {[%clk 0:03:44.9]} 17. Rfd1 {[%clk 0:03:22.1]} 17... a5 {[%clk 0:03:38.5]} 18. Rd2 {[%clk 0:03:07.6]} 18... Bg6 {[%clk 0:03:28.6]} 19. Bd3 {[%clk 0:03:00.2]} 19... e4 {[%clk 0:03:23.2]} 20. Nh4 {[%clk 0:02:39.1]} 20... exd3 {[%clk 0:03:18.9]} 21. Qb3 {[%clk 0:02:37.4]} 21... c4 {[%clk 0:03:14.7]} 22. Qa4 {[%clk 0:02:35.2]} 22... Ne4 {[%clk 0:02:45.4]} 23. Rdd1 {[%clk 0:02:27.8]} 23... Bh5 {[%clk 0:02:37.9]} 24. g4 {[%clk 0:02:21.8]} 24... Bg6 {[%clk 0:02:16.7]} 25. Nxg6 {[%clk 0:02:20]} 25... fxg6 {[%clk 0:02:11.5]} 26. Kg2 {[%clk 0:02:06.3]} 26... Rf8 {[%clk 0:01:54]} 27. Rf1 {[%clk 0:02:01]} 27... Rxf2+ {[%clk 0:01:49.3]} 28. Rxf2 {[%clk 0:01:59.2]} 28... Qg3+ {[%clk 0:01:39.2]} 29. Kh1 {[%clk 0:01:55]} 29... Nxf2# {[%clk 0:01:36.5]} 0-1`;

    try {
      const sfReport = await analyzeFullGamePgnWithStockfish(realGamePgn, {
        perspectiveSide: 'b',
      });

      expect(sfReport.engineLabel).toContain('Stockfish 19');
      expect(sfReport.moves.length).toBe(58);
      expect(sfReport.perspectiveSide).toBe('b');

      // 27... Rxf2+!! (moveNumber 27, side 'b') MUST be classified as Brilliant (!!)
      const rxf2Move = sfReport.moves.find((m) => m.moveNumber === 27 && m.side === 'b');
      expect(rxf2Move).toBeDefined();
      expect(rxf2Move?.san).toBe('Rxf2+');
      expect(rxf2Move?.quality).toBe('brilliant');
      expect(rxf2Move?.sacrificedPiece).toBe('r');
      expect(rxf2Move?.sacrificedSquare).toBe('f2');
      expect(rxf2Move?.netSacrificeCp ?? 0).toBeGreaterThanOrEqual(200);

      // Positional moves 10... Bd6 & 22... Ne4 must NEVER be falsely flagged as blunders/mistakes
      const bd6Move = sfReport.moves.find((m) => m.moveNumber === 10 && m.side === 'b');
      const ne4Move = sfReport.moves.find((m) => m.moveNumber === 22 && m.side === 'b');
      expect(['best', 'excellent', 'good', 'great', 'book']).toContain(bd6Move?.quality);
      expect(['best', 'excellent', 'good', 'great']).toContain(ne4Move?.quality);

      // Winner ontari111 (Black) must score higher accuracy than GUSCHINVIKTOR (White)
      expect(sfReport.blackAccuracy).toBeGreaterThan(sfReport.whiteAccuracy);
      expect(sfReport.blackAccuracy).toBeGreaterThanOrEqual(88);
      expect(sfReport.blackQualityCounts?.brilliant ?? 0).toBeGreaterThanOrEqual(1);

      // Perspective-aware Coach commentary: ontari111 ('b') is "Bạn", while GUSCHINVIKTOR ('w') is named
      const blackSpeech = resolvePerspectiveCoachSpeech(
        rxf2Move!,
        'b',
        sfReport.whiteName,
        sfReport.blackName,
      );
      expect(blackSpeech).toContain('Bạn');

      const whiteMistake = sfReport.moves.find(
        (m) => m.side === 'w' && (m.quality === 'blunder' || m.quality === 'mistake'),
      );
      if (whiteMistake) {
        const oppSpeech = resolvePerspectiveCoachSpeech(
          whiteMistake,
          'b',
          sfReport.whiteName,
          sfReport.blackName,
        );
        expect(oppSpeech).not.toMatch(/\bBạn\b/);
        expect(oppSpeech).toContain('GUSCHINVIKTOR');
      }

      // 3. Anti-False-Brilliant Regression Gate across 11 direct & indirect piece-hanging blunders
      const blunderCases = [
        { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 3 3', move: 'Bxf7+' },
        { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 3 3', move: 'Nxe5' },
        { fen: '1nbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQk - 0 3', move: 'Ng5' },
        { fen: '1nbqkbnr/pppp1ppp/8/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQk - 0 3', move: 'Bxf7+' },
        { fen: 'rnb1kbnr/pppp1ppp/8/4p3/3qP3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', move: 'Nc3' },
        { fen: 'rnbqkb1r/pppp1ppp/5n2/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 2', move: 'Qh5' },
        { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 2', move: 'Ng5' },
        { fen: 'rnbqkbnr/ppp2ppp/8/3p4/4p3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3', move: 'Bc4' },
        { fen: 'rnb1kbnr/pppp1ppp/8/4p3/8/1q6/P1PPPPPP/RNBQKBNR w KQkq - 0 3', move: 'h3' },
        { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', move: 'Qg5' },
        { fen: 'rnbqk2r/pppp2Qp/5p1n/2b1p3/8/1P2P1P1/P1PP1P1P/RNB1KBNR b KQkq - 0 5', move: 'Nc6' },
      ];
      for (const bc of blunderCases) {
        const loc = analyzeSingleMoveWithCoach(bc.fen, bc.move);
        const sf = await analyzeSingleMoveWithStockfish(bc.fen, bc.move);
        expect(loc?.quality, `Local false brilliant on ${bc.move}`).not.toBe('brilliant');
        expect(sf.analysis?.quality, `SF19 false brilliant on ${bc.move}`).not.toBe('brilliant');
        expect(['mistake', 'blunder', 'inaccuracy']).toContain(sf.analysis?.quality);
      }
    } finally {
      shutdownStockfishAdapter();
    }
  }, 60000);
});

describe('Vietnamese Chess Speech Normalizer & Balanced EvalBar Stability', () => {
  it('converts English/Vietnamese SAN moves and file coordinates (Qa3, e4, g6, cột g, Qxf7#) into natural Vietnamese', () => {
    expect(cleanTextForVietnameseSpeech('Nước Qa3 rất mạnh!')).toBe('Nước Hậu a ba rất mạnh!');
    expect(cleanTextForVietnameseSpeech('Trắng dọa Qxf7# chiếu hết!')).toContain(
      'Hậu ăn ép bảy chiếu hết',
    );
    expect(cleanTextForVietnameseSpeech('Sau 1.e4 e5 2.Nf3 Nc6')).toBe(
      'Sau e bốn e năm Mã ép ba Mã xê sáu',
    );
    expect(cleanTextForVietnameseSpeech('Đẩy Tốt [g7] lên [g6] bảo vệ cột g')).toBe(
      'Đẩy Tốt gờ bảy lên gờ sáu bảo vệ cột gờ',
    );
    expect(cleanTextForVietnameseSpeech('Tốt ăn trung tâm exd5 rồi O-O')).toBe(
      'Tốt ăn trung tâm Tốt e ăn đê năm rồi nhập thành cánh vua',
    );
    expect(cleanTextForVietnameseSpeech('Chiếu nghẹt: Qg8+! Rxg8 Nf7#')).toBe(
      'Chiếu nghẹt: Hậu gờ tám chiếu Xe ăn gờ tám Mã ép bảy chiếu hết',
    );
    // Normal Vietnamese words with e/g/h must remain untouched
    expect(cleanTextForVietnameseSpeech('Em gái giữ ghế an toàn ở hàng dưới')).toBe(
      'Em gái giữ ghế an toàn ở hàng dưới',
    );
    // Chess loanwords and technical abbreviations convert to clean Vietnamese phonetics
    expect(cleanTextForVietnameseSpeech('Đấu Bot 1300 Elo mở gói Pro')).toBe(
      'Đấu bót 1300 ê lô mở gói prô',
    );
  });

  it('keeps evaluatePositionBalancedCp stable (no artificial odd-ply drop) across accurate opening moves', () => {
    const chess = new Chess();
    const evals: number[] = [evaluatePositionBalancedCp(chess.fen())];
    const accurateBookMoves = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5'];
    for (const uci of accurateBookMoves) {
      expect(applyUciMove(chess, uci)).not.toBeNull();
      evals.push(evaluatePositionBalancedCp(chess.fen()));
    }
    // Every consecutive accurate book move must stay within ±20cp (old depth-1 oscillated by ~50cp every ply!)
    for (let i = 1; i < evals.length; i += 1) {
      expect(
        Math.abs(evals[i] - evals[i - 1]),
        `Eval swung unexpectedly from ${evals[i - 1]} to ${evals[i]} at ply ${i}`,
      ).toBeLessThanOrEqual(20);
    }

    // Real blunder (hanging Queen) must still immediately register a huge swing
    const blunderChess = new Chess('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2');
    expect(applyUciMove(blunderChess, 'd8g5')).not.toBeNull(); // Qg5? hanging Queen to Nxg5!
    expect(evaluatePositionBalancedCp(blunderChess.fen())).toBeGreaterThanOrEqual(450);
  });

  it('filters live match commentary strictly to Brilliant (!!), Mistake (?), and Blunder (??) moves', () => {
    // 1. Routine book / developing / castling moves MUST NOT trigger live match commentary
    const startFen = new Chess().fen();
    const bookMove = analyzeSingleMoveWithCoach(startFen, 'e2e4');
    expect(bookMove?.quality).toBe('book');
    expect(shouldCommentateLiveMatchMove(bookMove)).toBe(false);

    const castleFen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    const castleMove = analyzeSingleMoveWithCoach(castleFen, 'e1g1');
    expect(shouldCommentateLiveMatchMove(castleMove)).toBe(false);

    // 2. Direct Queen Sacrifice for Smothered Mate (Qg8+!! Rxg8 Nf7#) MUST be Brilliant (!!)
    const smotheredFen = 'r4r1k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1';
    const brilliantDirect = analyzeSingleMoveWithCoach(smotheredFen, 'b3g8');
    expect(brilliantDirect?.quality).toBe('brilliant');
    expect(shouldCommentateLiveMatchMove(brilliantDirect)).toBe(true);
    expect(brilliantDirect?.coachSpeechVi).toContain('Nước đi thiên tài!!');

    // 3. Direct Queen Sacrifice for Back-Rank Mate (Qb8+!! Nxb8 Rd8#) MUST be Brilliant (!!)
    const operaFen = '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16';
    const operaSac = analyzeSingleMoveWithCoach(operaFen, 'b3b8');
    expect(operaSac?.quality).toBe('brilliant');
    expect(shouldCommentateLiveMatchMove(operaSac)).toBe(true);
    expect(operaSac?.coachSpeechVi).toContain('Nước đi thiên tài!!');

    // 4. Indirect Queen Sacrifice (5. Nxe5!! leaving Qd1 hanging for Bxf7+ Ke7 Nd5#) MUST be Brilliant (!!)
    const indirectSacFen = 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5';
    const indirectSac = analyzeSingleMoveWithCoach(indirectSacFen, 'f3e5');
    expect(indirectSac?.quality).toBe('brilliant');
    expect(shouldCommentateLiveMatchMove(indirectSac)).toBe(true);
    expect(indirectSac?.coachSpeechVi).toContain('Nước đi thiên tài!!');

    // 5. Hanging a Queen for nothing (Qg5?? into Nxg5) MUST be a Blunder (??), NEVER Brilliant
    const blunderFen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
    const blunderMove = analyzeSingleMoveWithCoach(blunderFen, 'd8g5');
    expect(blunderMove?.quality).toBe('blunder');
    expect(shouldCommentateLiveMatchMove(blunderMove)).toBe(true);
    expect(blunderMove?.coachSpeechVi).toContain('Sai lầm nghiêm trọng!');
  });

  it('protects active TTS voice from being cut off when subsequent moves occur (queueIfSpeaking)', () => {
    const origWindow = (globalThis as { window?: unknown }).window;
    const origAudio = (globalThis as { Audio?: unknown }).Audio;

    class MockAudioElement {
      public src = '';
      public volume = 1;
      public playbackRate = 1;
      public preload = 'auto';
      public ended = false;
      public paused = true;
      public pauseCalls = 0;
      public playedSrcs: string[] = [];
      private listeners = new Map<string, Set<() => void>>();

      addEventListener(evt: string, fn: () => void) {
        if (!this.listeners.has(evt)) this.listeners.set(evt, new Set());
        this.listeners.get(evt)!.add(fn);
      }

      removeEventListener(evt: string, fn: () => void) {
        this.listeners.get(evt)?.delete(fn);
      }

      removeAttribute(attr: string) {
        if (attr === 'src') this.src = '';
      }

      load() {}

      pause() {
        this.pauseCalls += 1;
        this.paused = true;
      }

      play() {
        this.paused = false;
        this.ended = false;
        this.playedSrcs.push(this.src);
        this.emit('play');
        this.emit('playing');
        return Promise.resolve();
      }

      finishPlayback() {
        this.ended = true;
        this.paused = true;
        this.emit('ended');
      }

      private emit(evt: string) {
        this.listeners.get(evt)?.forEach((fn) => fn());
      }
    }

    let createdAudio: MockAudioElement | null = null;
    const FakeAudioCtor = function (this: unknown) {
      createdAudio = new MockAudioElement();
      return createdAudio;
    } as unknown as typeof Audio;

    (globalThis as { window?: unknown }).window = {};
    (globalThis as { Audio?: unknown }).Audio = FakeAudioCtor;

    try {
      stopSpeech();
      // First critical move starts speaking
      speakVietnamese('Sai lầm nghiêm trọng! Nước Hậu g5 bị bỏ không.', {
        queueIfSpeaking: true,
        muted: false,
        volume: 0.85,
      });
      expect(isSpeechPlaying()).toBe(true);
      expect(createdAudio).not.toBeNull();
      const audio = createdAudio!;
      const pausesAfterFirstStart = audio.pauseCalls;
      expect(audio.playedSrcs.length).toBe(1);

      // Second critical move happens BEFORE first audio finishes -> MUST NOT cut off first audio!
      speakVietnamese('Nước đi thiên tài!! Bạn táo bạo thí Hậu ở g8!', {
        queueIfSpeaking: true,
        muted: false,
        volume: 0.85,
      });
      expect(audio.pauseCalls).toBe(pausesAfterFirstStart);
      expect(audio.playedSrcs.length).toBe(1);
      expect(decodeURIComponent(audio.src)).toContain('Sai lầm nghiêm trọng');

      // Once first audio naturally finishes, the queued second commentary plays automatically!
      audio.finishPlayback();
      expect(audio.playedSrcs.length).toBe(2);
      expect(decodeURIComponent(audio.src)).toContain('Nước đi thiên tài');

      audio.finishPlayback();
      expect(isSpeechPlaying()).toBe(false);
    } finally {
      stopSpeech();
      (globalThis as { window?: unknown }).window = origWindow;
      (globalThis as { Audio?: unknown }).Audio = origAudio;
    }
  });
});

describe('DuckChess SQLite Database, VN Legal Consent, Friends (ID/Username) & Assets', () => {
  it('enforces Vietnamese legal consent (2026.1-VN), mandatory first-login Elo state, Friends by ID/Username, Match History & PNG icons', async () => {
    const [fsModName, pathModName] = ['node:fs', 'node:path'];
    const fs = (await import(fsModName)) as {
      existsSync: (p: string) => boolean;
      readFileSync: (p: string) => Uint8Array;
    };
    const path = (await import(pathModName)) as {
      resolve: (...parts: string[]) => string;
    };
    const cwd =
      (globalThis as unknown as { process?: { cwd?: () => string } }).process?.cwd?.() ?? '.';
    const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

    // 1. Verify all 4 transparent-cut DuckChess PNG assets exist with valid PNG header & non-trivial size
    for (const iconFile of ['duckchess-logo.png', 'hoc.png', 'bot.png', 'phantich.png']) {
      const fullPath = path.resolve(cwd, 'public/assets/icons', iconFile);
      expect(fs.existsSync(fullPath), `Missing icon ${iconFile}`).toBe(true);
      const buf = fs.readFileSync(fullPath);
      expect(buf.length).toBeGreaterThan(10000);
      expect(Array.from(buf.slice(0, 8))).toEqual(pngSig);
    }

    // 2. Test isolated in-memory SQLite database engine
    // @ts-expect-error .mjs backend module tested directly in Vitest
    const { createDuckChessDatabase } = await import('../../backend/duckchessDb.mjs');
    const dbSvc = createDuckChessDatabase(':memory:');

    try {
      // Edge case A: Registration WITHOUT ticking both VN legal consent checkboxes MUST throw
      expect(() =>
        dbSvc.registerAccount({
          username: 'ontari_vn',
          password: 'password123',
          displayName: 'Ontari VN',
          acceptTerms: true,
          acceptPrivacy: false,
        }),
      ).toThrow(/Điều khoản sử dụng|dữ liệu cá nhân/i);

      // Main flow A: Registration WITH explicit consent records audit timestamps & sets onboardingCompleted = false
      const regA = dbSvc.registerAccount({
        username: 'ontari_vn',
        password: 'password123',
        displayName: 'Ontari VN',
        acceptTerms: true,
        acceptPrivacy: true,
        consentVersion: '2026.1-VN',
      });
      expect(regA.token).toBeTruthy();
      expect(regA.user.username).toBe('ontari_vn');
      expect(regA.user.publicCode).toMatch(/^DC-\d{6}$/);
      expect(regA.user.onboardingCompleted).toBe(false);
      expect(regA.user.termsAcceptedAt).toBeTruthy();
      expect(regA.user.privacyAcceptedAt).toBeTruthy();
      expect(regA.user.consentVersion).toBe('2026.1-VN');

      // Login works via BOTH username AND DC-XXXXXX publicCode, and rejects wrong password
      const loginByCode = dbSvc.loginAccount({
        identifier: regA.user.publicCode,
        password: 'password123',
      });
      expect(loginByCode.user.id).toBe(regA.user.id);
      expect(() =>
        dbSvc.loginAccount({
          identifier: 'ontari_vn',
          password: 'wrong_password',
        }),
      ).toThrow();

      // Main flow B: Register Friend user B & test Friend Search + Request + Accept by ID & @username
      const regB = dbSvc.registerAccount({
        username: 'ban_co_vua',
        password: 'password456',
        displayName: 'Bạn Cờ Vua',
        acceptTerms: true,
        acceptPrivacy: true,
      });

      // Reject self-friend edge case
      expect(() => dbSvc.sendFriendRequest(regA.user.id, regA.user.publicCode)).toThrow();

      // Search by DC-XXXXXX code and @username (exposes publicCode as id, NEVER internal users.id)
      const searchById = dbSvc.searchUsers(regA.user.id, regB.user.publicCode);
      expect(searchById.some((u: { id: string }) => u.id === regB.user.publicCode)).toBe(true);
      expect(searchById.some((u: { id: string }) => u.id === regB.user.id)).toBe(false);
      const searchByHandle = dbSvc.searchUsers(regA.user.id, '@ban_co_vua');
      expect(searchByHandle.some((u: { id: string }) => u.id === regB.user.publicCode)).toBe(true);

      // Send request by DC-XXXXXX ID -> B sees incoming -> B accepts by publicCode -> both are friends
      const afterReq = dbSvc.sendFriendRequest(regA.user.id, regB.user.publicCode);
      expect(afterReq.overview.outgoing.length).toBe(1);

      const bIncoming = dbSvc.getFriendshipOverview(regB.user.id);
      expect(bIncoming.incoming.length).toBe(1);
      expect(bIncoming.incoming[0].id).toBe(regA.user.publicCode);

      const afterAccept = dbSvc.respondFriendRequest(regB.user.id, bIncoming.incoming[0].id, 'accept');
      expect(
        afterAccept.overview.friends.some((f: { id: string }) => f.id === regA.user.publicCode),
      ).toBe(true);
      expect(
        dbSvc
          .getFriendshipOverview(regA.user.id)
          .friends.some((f: { id: string }) => f.id === regB.user.publicCode),
      ).toBe(true);

      // Main flow C: Record & fetch Match History with PGN
      const savedMatch = dbSvc.recordMatch(regA.user.id, {
        mode: 'sparring',
        timeLabel: 'Đấu Bot',
        whiteName: 'Ontari VN',
        blackName: 'Bot Gia Sư (1000)',
        whiteElo: 850,
        blackElo: 1000,
        playerSide: 'w',
        result: '1-0',
        outcome: 'win',
        accuracy: 92.4,
        movesCount: 7,
        pgn: '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0',
      });
      expect(savedMatch.id).toBeTruthy();
      const history = dbSvc.listMatches(regA.user.id);
      expect(history.length).toBe(1);
      expect(history[0].outcome).toBe('win');
      expect(history[0].pgn).toContain('Qxf7#');
    } finally {
      dbSvc.close();
    }
  }, 25000);

  it('prevents level-skipping (nhảy cóc) across all 64 tiles including Pro & Elo-placed Stage 7 (Tile 59 bug)', () => {
    // 1. Even with Pro VIP active, starting at Stage 0 unlocks ONLY Tile 1; Tiles 2..64 (including Stage 0 Boss Tile 8) are locked
    const p0 = buildAdventureMapProgression({
      stages: CURRICULUM_STAGES,
      completedLessonIds: [],
      completedBossStageIds: [],
      unlockedStageIds: ['stage-0'],
      isPro: true,
    });
    expect(p0.allNodes.length).toBe(64);
    expect(p0.allNodes[0].sequenceLocked).toBe(false);
    expect(p0.allNodes[0].unlocked).toBe(true);
    for (let idx = 1; idx < p0.allNodes.length; idx += 1) {
      expect(p0.allNodes[idx].sequenceLocked, `Tile #${idx + 1} allowed skipping`).toBe(true);
      expect(p0.allNodes[idx].unlocked).toBe(false);
    }

    // Completing 6 of 7 Stage 0 lessons still keeps Stage 0 Boss (Tile 8) locked until Lesson 7 is done
    const sixLessons = CURRICULUM_STAGES[0].lessons.slice(0, 6).map((l) => l.id);
    const pSix = buildAdventureMapProgression({
      stages: CURRICULUM_STAGES,
      completedLessonIds: sixLessons,
      completedBossStageIds: [],
      unlockedStageIds: ['stage-0'],
      isPro: true,
    });
    expect(pSix.allNodes[6].sequenceLocked).toBe(false); // Tile 7 reachable
    expect(pSix.allNodes[7].sequenceLocked).toBe(true); // Boss Tile 8 still locked!
    expect(pSix.allNodes[8].sequenceLocked).toBe(true); // Stage 1 Tile 9 still locked!

    // 2. Exact screenshot regression: Even if Elo Test unlocked up to Stage 7 (starts at Tile 57, index 56),
    // Tile 58 (index 57) and Tile 59 (index 58) MUST remain sequenceLocked until 57 and 58 are completed!
    const allStageIds = CURRICULUM_STAGES.map((s) => s.id);
    const pStage7 = buildAdventureMapProgression({
      stages: CURRICULUM_STAGES,
      completedLessonIds: [],
      completedBossStageIds: [],
      unlockedStageIds: allStageIds,
      isPro: true,
    });
    const frontierIdx = resolveActiveFrontierNodeIndex({
      allNodes: pStage7.allNodes,
      stageStartIndices: pStage7.stageStartIndices,
      stages: CURRICULUM_STAGES,
      targetStageId: 'stage-7',
    });
    expect(frontierIdx).toBe(56); // Tile 57 (1-based)
    expect(pStage7.allNodes[56].index).toBe(57);
    expect(pStage7.allNodes[56].sequenceLocked).toBe(false);

    // Tile 58 & Tile 59 MUST be locked and point back to prerequisite Tile 57
    expect(pStage7.allNodes[57].index).toBe(58);
    expect(pStage7.allNodes[57].sequenceLocked).toBe(true);
    expect(pStage7.allNodes[57].prerequisiteIndex).toBe(57);

    expect(pStage7.allNodes[58].index).toBe(59);
    expect(pStage7.allNodes[58].sequenceLocked).toBe(true);
    expect(pStage7.allNodes[58].prerequisiteIndex).toBe(57);

    // After completing Tile 57, Tile 58 unlocks, while Tile 59 STILL stays locked (prerequisite Tile 58)
    const stage7Lesson1 = CURRICULUM_STAGES[7].lessons[0].id;
    const pAfter57 = buildAdventureMapProgression({
      stages: CURRICULUM_STAGES,
      completedLessonIds: [stage7Lesson1],
      completedBossStageIds: [],
      unlockedStageIds: allStageIds,
      isPro: true,
    });
    expect(pAfter57.allNodes[57].sequenceLocked).toBe(false); // Tile 58 unlocked
    expect(pAfter57.allNodes[58].sequenceLocked).toBe(true); // Tile 59 STILL locked!
    expect(pAfter57.allNodes[58].prerequisiteIndex).toBe(58);
  });

  it('persists & recovers Bot match history across reloads even when legacy browser account initially had no SQLite session token', async () => {
    // @ts-expect-error .mjs backend module tested directly in Vitest
    const { createDuckChessDatabase } = await import('../../backend/duckchessDb.mjs');
    // @ts-expect-error .mjs HTTP handler tested directly in Vitest
    const { handleDbApiHttpRequest } = await import('../../backend/dbHttpHandler.mjs');
    const [streamModName] = ['node:stream'];
    const { Readable } = (await import(streamModName)) as {
      Readable: { from: (chunks: string[]) => Record<string, unknown> };
    };

    const dbSvc = createDuckChessDatabase(':memory:');
    const origLocalStorage = (globalThis as { localStorage?: unknown }).localStorage;
    const origFetch = globalThis.fetch;

    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => store.clear(),
    };
    (globalThis as { localStorage?: unknown }).localStorage = mockStorage;

    // Route /api/db/* fetch calls directly into handleDbApiHttpRequest against in-memory SQLite
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = typeof input === 'string' ? input : input.toString();
      const bodyStr = typeof init?.body === 'string' ? init.body : '';
      const req = Object.assign(Readable.from(bodyStr ? [bodyStr] : []), {
        method: init?.method ?? 'GET',
        url: urlStr,
        headers: (init?.headers as Record<string, string>) ?? {},
      });
      let statusCode = 200;
      let respText = '';
      const headersOut: Record<string, string> = {};
      const res = {
        get statusCode() {
          return statusCode;
        },
        set statusCode(code: number) {
          statusCode = code;
        },
        setHeader(k: string, v: string | string[]) {
          headersOut[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v);
        },
        end(chunk?: string) {
          respText = chunk ?? '';
        },
      };
      await handleDbApiHttpRequest(req, res, dbSvc);
      return new Response(respText, {
        status: statusCode,
        headers: headersOut,
      });
    }) as typeof fetch;

    try {
      clearAllClientSessionStorage();
      // Simulate a pre-existing logged-in user in browser localStorage WITHOUT any SESSION_TOKEN
      const legacyUser = {
        id: 'quick_legacy_9988',
        username: 'kythu_9988',
        publicCode: 'DC-998877',
        bio: '',
        displayName: 'Kỳ Thủ Cũ',
        provider: 'quick',
        avatarColor: '#10b981',
        onboardingCompleted: true,
        learnerTrack: 'tested',
        eloRating: 1120,
        tier: 'intermediate',
        xp: 120,
        streak: 2,
        isPro: false,
        licenseKey: null,
        voiceEnabled: true,
        voiceVolume: 0.85,
        voiceMuted: false,
        voiceGender: 'female',
        voiceRate: 1.3,
        recommendedStageId: 'stage-2',
        unlockedStageIds: ['stage-0', 'stage-1', 'stage-2'],
        completedLessonIds: ['s0-l1'],
        completedBossStageIds: [],
        lastSkillScores: null,
        createdAt: '2026-12-09T10:00:00.000Z',
      };
      mockStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, legacyUser.id);
      mockStorage.setItem(STORAGE_KEYS.USERS_MAP, JSON.stringify({ [legacyUser.id]: legacyUser }));
      expect(getStoredSessionToken()).toBeNull();

      // Also seed an older cached Bot match in LOCAL_MATCHES_FALLBACK (simulating a match played before fix)
      const preExistingCachedMatch = {
        id: 'match_cached_before_fix',
        userId: legacyUser.id,
        mode: 'sparring',
        timeLabel: 'Đấu Bot',
        whiteName: 'Kỳ Thủ Cũ',
        blackName: 'Bot Gia Sư (750)',
        whiteElo: 1120,
        blackElo: 750,
        playerSide: 'w',
        result: '1-0',
        outcome: 'win',
        accuracy: null,
        movesCount: 4,
        pgn: '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0',
        playedAt: '2026-12-09T11:00:00.000Z',
      };
      mockStorage.setItem(
        STORAGE_KEYS.LOCAL_MATCHES_FALLBACK,
        JSON.stringify([preExistingCachedMatch]),
      );

      // 1. User completes a new Bot match -> auto-syncs legacy user to SQLite, issues session token & records match!
      const recorded = await apiRecordMatch(
        {
          mode: 'sparring',
          timeLabel: 'Đấu Bot',
          whiteName: 'Kỳ Thủ Cũ',
          blackName: 'Bot Gia Sư (1050)',
          whiteElo: 1120,
          blackElo: 1050,
          playerSide: 'w',
          result: '1-0',
          outcome: 'win',
          movesCount: 4,
          pgn: '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0',
          playedAt: '2026-12-09T12:00:00.000Z',
        },
        legacyUser.id,
      );
      expect(recorded).not.toBeNull();
      expect(getStoredSessionToken()).toBeTruthy();

      // Server MUST ignore client-supplied 'quick_legacy_9988' and assign a fresh `quick_<ts>_<rand>` ID
      const assignedServerId = mockStorage.getItem(STORAGE_KEYS.CURRENT_USER_ID)!;
      expect(assignedServerId).toMatch(/^quick_\d+_[0-9a-f]+$/);
      expect(assignedServerId).not.toBe(legacyUser.id);
      expect(dbSvc.getUserById(legacyUser.id)).toBeNull();
      expect(dbSvc.getUserById(assignedServerId)?.displayName).toBe('Kỳ Thủ Cũ');
      expect(dbSvc.listMatches(assignedServerId).length).toBe(1);

      // 2. Simulate page reload & opening ProfileView: apiFetchMatchHistory merges BOTH SQLite match AND pre-existing local match, and backfills SQLite!
      const mergedHistory = await apiFetchMatchHistory(legacyUser.id);
      expect(mergedHistory.length).toBe(2);
      expect(mergedHistory[0].blackName).toContain('1050');
      expect(mergedHistory[1].id).toBe('match_cached_before_fix');

      // Wait a microtask tick for background backfill to finish writing preExistingCachedMatch into SQLite
      await new Promise((r) => setTimeout(r, 40));
      expect(dbSvc.listMatches(assignedServerId).length).toBe(2);
    } finally {
      clearAllClientSessionStorage();
      (globalThis as { localStorage?: unknown }).localStorage = origLocalStorage;
      globalThis.fetch = origFetch;
      dbSvc.close();
    }
  });

  it('unlocks all lessons 100% free sequentially (no Pro paywall) and runs full Cloudflare Worker + D1 SQLite API end-to-end', async () => {
    // 1. Verify non-Pro users (isPro: false) unlock Lesson 3 (previously Pro-gated!) as soon as Lessons 1 & 2 are completed
    const firstTwo = CURRICULUM_STAGES[0].lessons.slice(0, 2).map((l) => l.id);
    const progFree = buildAdventureMapProgression({
      stages: CURRICULUM_STAGES,
      completedLessonIds: firstTwo,
      completedBossStageIds: [],
      unlockedStageIds: ['stage-0'],
      isPro: false,
    });
    expect(progFree.allNodes[2].sequenceLocked).toBe(false);
    expect(progFree.allNodes[2].proLocked).toBe(false);
    expect(progFree.allNodes[2].unlocked).toBe(true); // Tile 3 unlocked 100% free!
    expect(progFree.allNodes[3].sequenceLocked).toBe(true); // Tile 4 still waits for Tile 3

    // 2. Build a real SQLite-backed Cloudflare D1 binding simulator and test cloudflare/worker.mjs end-to-end
    const [modName] = ['node:module'];
    const { createRequire } = (await import(modName)) as {
      createRequire: (u: string) => (id: string) => {
        DatabaseSync: new (p: string) => {
          close: () => void;
          prepare: (sql: string) => {
            get: (...args: unknown[]) => Record<string, unknown> | undefined;
            all: (...args: unknown[]) => Array<Record<string, unknown>>;
            run: (...args: unknown[]) => { changes: number };
          };
        };
      };
    };
    const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
    const rawSqlite = new DatabaseSync(':memory:');

    const makeD1Stmt = (sql: string, boundArgs: unknown[] = []) => ({
      bind: (...args: unknown[]) => makeD1Stmt(sql, args),
      first: async () => rawSqlite.prepare(sql).get(...boundArgs) ?? null,
      all: async () => ({ results: rawSqlite.prepare(sql).all(...boundArgs) }),
      run: async () => {
        const res = rawSqlite.prepare(sql).run(...boundArgs);
        return { success: true, meta: { changes: Number(res.changes ?? 0) } };
      },
    });
    const mockD1 = {
      prepare: (sql: string) => makeD1Stmt(sql),
      batch: async (stmts: Array<{ run: () => Promise<unknown> }>) => {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        return out;
      },
    };

    // @ts-expect-error .mjs Cloudflare Worker entrypoint tested directly in Vitest
    const cfWorkerMod = await import('../../cloudflare/worker.mjs');
    const cfWorker = cfWorkerMod.default;
    const env = { DB: mockD1 };
    const ctx = { waitUntil: () => {} };

    try {
      // Healthz check
      const hRes = await cfWorker.fetch(new Request('https://duckchess.pages.dev/healthz'), env, ctx);
      const hJson = (await hRes.json()) as { ok: boolean; runtime: string; d1Bound: boolean };
      expect(hJson.ok).toBe(true);
      expect(hJson.runtime).toBe('cloudflare-workers');
      expect(hJson.d1Bound).toBe(true);

      // Unauthenticated search must now be blocked (401) to prevent account scraping!
      const unauthSearchRes = await cfWorker.fetch(
        new Request('https://duckchess.pages.dev/api/db/friends/search?q=DC-100001'),
        env,
        ctx,
      );
      expect(unauthSearchRes.status).toBe(401);

      // Register via Web Crypto PBKDF2-SHA256 & Login by DC-XXXXXX code
      const regRes = await cfWorker.fetch(
        new Request('https://duckchess.pages.dev/api/db/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: 'cf_player',
            password: 'secretPassword99',
            displayName: 'Cloudflare Kỳ Thủ',
            acceptTerms: true,
            acceptPrivacy: true,
          }),
        }),
        env,
        ctx,
      );
      const regJson = (await regRes.json()) as {
        ok: boolean;
        token: string;
        user: { id: string; publicCode: string };
      };
      expect(regJson.ok).toBe(true);
      expect(regJson.token).toBeTruthy();

      // Authenticated friend search succeeds & hides internal DB primary key (`id` === `publicCode`)
      const sRes = await cfWorker.fetch(
        new Request('https://duckchess.pages.dev/api/db/friends/search?q=DC-100001', {
          headers: { Authorization: `Bearer ${regJson.token}` },
        }),
        env,
        ctx,
      );
      const sJson = (await sRes.json()) as {
        ok: boolean;
        results: Array<{ id: string; username: string; publicCode: string }>;
      };
      expect(sJson.ok).toBe(true);
      expect(sJson.results[0]?.username).toBe('minhquan');
      expect(sJson.results[0]?.id).toBe('DC-100001');

      const loginRes = await cfWorker.fetch(
        new Request('https://duckchess.pages.dev/api/db/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: regJson.user.publicCode,
            password: 'secretPassword99',
          }),
        }),
        env,
        ctx,
      );
      const loginJson = (await loginRes.json()) as { ok: boolean; user: { id: string } };
      expect(loginJson.ok).toBe(true);
      expect(loginJson.user.id).toBe(regJson.user.id);

      // Friend request & Match History on Cloudflare D1
      const freqRes = await cfWorker.fetch(
        new Request('https://duckchess.pages.dev/api/db/friends/request', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${regJson.token}`,
          },
          body: JSON.stringify({ targetQuery: 'DC-100001' }),
        }),
        env,
        ctx,
      );
      const freqJson = (await freqRes.json()) as {
        ok: boolean;
        overview: { outgoing: Array<{ username: string }> };
      };
      expect(freqJson.ok).toBe(true);
      expect(freqJson.overview.outgoing[0]?.username).toBe('minhquan');

      const mSaveRes = await cfWorker.fetch(
        new Request('https://duckchess.pages.dev/api/db/matches', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${regJson.token}`,
          },
          body: JSON.stringify({
            match: {
              mode: 'sparring',
              whiteName: 'Cloudflare Kỳ Thủ',
              blackName: 'Bot Gia Sư (1050)',
              playerSide: 'w',
              result: '1-0',
              outcome: 'win',
              movesCount: 4,
              pgn: '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0',
            },
          }),
        }),
        env,
        ctx,
      );
      expect(mSaveRes.status).toBe(200);

      const mListRes = await cfWorker.fetch(
        new Request(
          `https://duckchess.pages.dev/api/db/matches?userId=${encodeURIComponent(regJson.user.id)}`,
          {
            headers: {
              Authorization: `Bearer ${regJson.token}`,
            },
          },
        ),
        env,
        ctx,
      );
      const mListJson = (await mListRes.json()) as {
        ok: boolean;
        matches: Array<{ pgn: string }>;
      };
      expect(mListJson.ok).toBe(true);
      expect(mListJson.matches.length).toBe(1);
      expect(mListJson.matches[0].pgn).toContain('Qxf7#');
    } finally {
      rawSqlite.close();
    }
  });

  it('splits long Vietnamese TTS sentences safely (<=95 chars, zero punctuation-only clauses) & paginates Username History 5 games at a time', async () => {
    // 1. Verify Edge TTS clause splitter never produces > 95-char UTF-8 clauses or punctuation-only fragments
    // @ts-expect-error .mjs Cloudflare Edge TTS helper verified directly in Vitest
    const { splitIntoSafeVietnameseClauses } = await import('../../cloudflare/edgeTts.mjs');

    const longSentence =
      'Nước đi thiên tài!! Bạn táo bạo thí Hậu ở e năm (5. Nxe5!!) khiến đường chéo bên cánh Vua của đối phương mở toang hoàn toàn và không thể đỡ nổi đòn chiếu hết liên hoàn ở ép bảy và đê năm!!';
    const clauses: string[] = splitIntoSafeVietnameseClauses(longSentence, 95);
    expect(clauses.length).toBeGreaterThanOrEqual(2);
    for (const c of clauses) {
      expect(c.length).toBeLessThanOrEqual(95);
      expect(/[A-Za-zÀ-ỹ0-9]/.test(c)).toBe(true);
      // Guaranteed < 200 UTF-8 bytes so Google Edge POP never rejects with HTTP 400
      expect(new TextEncoder().encode(c).byteLength).toBeLessThan(200);
    }
    expect(splitIntoSafeVietnameseClauses('!!! ??? ...', 95)).toEqual([]);

    // 2. Verify fast move counter & Column 2 link validator
    expect(countPgnFullMovesFast('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0')).toBe(4);
    await expect(importSingleChessGameLink('ontari111')).rejects.toThrow(/Ô số 1/i);

    // 3. Verify 5-at-a-time lazy pagination across multiple Chess.com monthly archives without running Stockfish
    const origFetch = globalThis.fetch;
    let fetchedArchiveCount = 0;

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/games/archives')) {
        return Response.json({
          archives: [
            'https://api.chess.com/pub/player/ontari111/games/2026/11',
            'https://api.chess.com/pub/player/ontari111/games/2026/12',
          ],
        });
      }
      if (url.endsWith('/2026/12')) {
        fetchedArchiveCount += 1;
        // 7 games in Dec 2026
        const games = Array.from({ length: 7 }, (_, i) => ({
          uuid: `dec_${i + 1}`,
          url: `https://www.chess.com/game/live/1200${i + 1}`,
          pgn: `[Result "${i % 2 === 0 ? '1-0' : '0-1'}"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0`,
          time_class: 'blitz',
          end_time: 1765000000 + i * 100,
          white: {
            username: i % 2 === 0 ? 'ontari111' : 'RivalA',
            rating: 1880,
            result: i % 2 === 0 ? 'win' : 'checkmated',
          },
          black: {
            username: i % 2 === 0 ? 'RivalA' : 'ontari111',
            rating: 1850,
            result: i % 2 === 0 ? 'checkmated' : 'win',
          },
        }));
        return Response.json({ games });
      }
      if (url.endsWith('/2026/11')) {
        fetchedArchiveCount += 1;
        // 4 games in Nov 2026
        const games = Array.from({ length: 4 }, (_, i) => ({
          uuid: `nov_${i + 1}`,
          url: `https://www.chess.com/game/live/1100${i + 1}`,
          pgn: `[Result "1/2-1/2"]\n\n1. d4 d5 2. c4 e6 1/2-1/2`,
          time_class: 'rapid',
          end_time: 1762000000 + i * 100,
          white: { username: 'ontari111', rating: 1840, result: 'agreed' },
          black: { username: 'RivalB', rating: 1835, result: 'agreed' },
        }));
        return Response.json({ games });
      }
      return new Response('Not found', { status: 404 });
    }) as typeof fetch;

    try {
      // First page: fetches ONLY Dec 2026 archive (1 month!), returns newest 5 games, hasMore = true
      const page1 = await fetchUserHistoryFirstPage('ontari111', 'chesscom', 5);
      expect(fetchedArchiveCount).toBe(1);
      expect(page1.items.length).toBe(5);
      expect(page1.hasMore).toBe(true);
      expect(page1.items[0].id).toBe('dec_7'); // newest first
      expect(page1.items[0].outcomeForUser).toBe('win');
      expect(page1.items[0].movesCount).toBe(3);

      // Click "More" #1: pulls remaining 2 games from Dec + fetches Nov archive on demand -> 10 games shown, 1 left
      const page2 = await fetchUserHistoryNextPage(page1, 5);
      expect(fetchedArchiveCount).toBe(2);
      expect(page2.items.length).toBe(10);
      expect(page2.hasMore).toBe(true);

      // Click "More" #2: reveals final 11th game, hasMore turns false!
      const page3 = await fetchUserHistoryNextPage(page2, 5);
      expect(page3.items.length).toBe(11);
      expect(page3.hasMore).toBe(false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('Chess.com Visual Explainable AI extracts L-shaped Knight pressure arrows (Nc6 -> d4 & e5), Pins, and Blunder refutations + scrubs personal handles from UI', async () => {
    const [fsModName, pathModName] = ['node:fs', 'node:path'];
    const fs = (await import(fsModName)) as {
      readFileSync: (p: string, enc: string) => string;
    };
    const path = (await import(pathModName)) as {
      resolve: (...parts: string[]) => string;
    };
    const { extractMoveVisualAnnotations, isKnightJumpGeometry } = await import(
      '../core/coach/boardAnnotations'
    );

    expect(isKnightJumpGeometry('c6', 'd4')).toBe(true);
    expect(isKnightJumpGeometry('c6', 'e5')).toBe(true);
    expect(isKnightJumpGeometry('b5', 'e8')).toBe(false);

    // 1. Exact Chess.com Game Review position: 4... Nc6 pressuring d4 (White pawn) & e5 (center)
    const fenBeforeNc6 =
      'rn1qkbnr/pbpp1ppp/1p2p3/8/3PP3/2NB4/PPP2PPP/R1BQK1NR b KQkq - 2 4';
    const fenAfterNc6 =
      'r2qkbnr/pbpp1ppp/1pn1p3/8/3PP3/2NB4/PPP2PPP/R1BQK1NR w KQkq - 3 5';
    const nc6Visual = extractMoveVisualAnnotations({
      fenBefore: fenBeforeNc6,
      uci: 'b8c6',
      fenAfter: fenAfterNc6,
      quality: 'good',
      bestMoveUci: 'b8c6',
      bestMoveSan: 'Nc6',
    });

    const arrowTargets = nc6Visual.arrows.map((a) => `${a.from}->${a.to}`).sort();
    expect(arrowTargets).toEqual(['c6->d4', 'c6->e5']);
    expect(nc6Visual.arrows.every((a) => a.isKnightL && a.color === 'orange')).toBe(true);
    expect(nc6Visual.explainSpeechVi).toContain('[d4]');
    expect(nc6Visual.explainSpeechVi).toContain('[e5]');

    // 2. True Sliding Pin (after ...d6 vacates d7): Bb5 pinning Nc6 directly against Ke8
    const pinVisual = extractMoveVisualAnnotations({
      fenBefore: 'r1bqkbnr/ppp2ppp/2np4/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 0 4',
      uci: 'f1b5',
      fenAfter: 'r1bqkbnr/ppp2ppp/2np4/1B2p3/4P3/2N2N2/PPPP1PPP/R1BQK2R b KQkq - 1 4',
      quality: 'book',
      bestMoveUci: 'f1b5',
      bestMoveSan: 'Bb5',
    });
    expect(pinVisual.arrows.some((a) => a.from === 'b5' && a.to === 'e8' && !a.isKnightL)).toBe(
      true,
    );

    // 3. Blunder leaving Queen hanging to Bc8xf5 + better move suggestion -> Red threat + Green best move
    const blunderVisual = extractMoveVisualAnnotations({
      fenBefore: 'r1bqkbnr/ppp2ppp/2np4/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 0 4',
      uci: 'h5f5',
      fenAfter: 'r1bqkbnr/ppp2ppp/2np4/4pQ2/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 4',
      quality: 'blunder',
      bestMoveUci: 'f1c4',
      bestMoveSan: 'Bc4',
    });
    expect(blunderVisual.arrows.some((a) => a.color === 'red' && a.to === 'f5')).toBe(true);
    expect(
      blunderVisual.arrows.some((a) => a.color === 'green' && a.from === 'f1' && a.to === 'c4'),
    ).toBe(true);

    // 4. Privacy gate: zero personal handles in UI inputs, placeholders, or DB seed lists
    const root =
      (globalThis as unknown as { process?: { cwd?: () => string } }).process?.cwd?.() ?? '.';
    const filesToAudit = [
      'src/views/GameDoctorView.tsx',
      'src/views/AuthView.tsx',
      'src/views/ProfileView.tsx',
      'backend/chessImport.mjs',
      'backend/duckchessDb.mjs',
      'cloudflare/d1Service.mjs',
    ];
    for (const rel of filesToAudit) {
      const content = fs.readFileSync(path.resolve(root, rel), 'utf8');
      expect(content).not.toMatch(/ontari111|duckconvitn/i);
    }
  });

  it('matches Chess.com Game Review V2 classifications across the 31-move sosanh.png benchmark game (Miss, Brilliant, Great, Mistake, Book)', async () => {
    const { analyzeFullGamePgnWithStockfish } = await import(
      '../core/chesscom/chessComService'
    );
    const { shutdownStockfishAdapter } = await import('../core/engine/stockfishAdapter');

    const sosanhPgn = `
[Event "Live Chess"]
[White "WhitePlayer"]
[Black "BlackPlayer"]
[Result "0-1"]

1. d4 c5 2. e4 cxd4 3. Nf3 e5 4. c3 dxc3 5. Nxc3 Bb4 6. Qd5 Nc6 7. Nxe5 Qe7
8. Nd3 Bxc3+ 9. bxc3 b6 10. f3 Bb7 11. h4 O-O-O 12. Qg5 h6 13. Qxg7 Nf6
14. Ba3 Qxa3 15. Qxf6 Rde8 16. Kf2 Rhg8 17. g3 Rg6 18. Qxf7 Reg8 19. g4 Rxg4
20. Qf6 Rxe4 21. Qf7 Rf8 22. Qg7 Rxf3+ 23. Kxf3 Ne5+ 24. Kf2 Nxd3+ 25. Bxd3 Qc5+
26. Qd4 Qf5+ 27. Kg1 Qg4+ 28. Kf2 Qf4+ 29. Kg1 Re1+ 30. Rxe1 Qg3+ 31. Kf1 Qg2# 0-1
`;

    try {
      const rep = await analyzeFullGamePgnWithStockfish(sosanhPgn);
      expect(rep.moves.length).toBe(62);

      const byLabel = new Map<string, (typeof rep.moves)[number]>();
      for (const m of rep.moves) {
        const key = `${m.moveNumber}${m.side === 'w' ? '.' : '...'} ${m.san}`;
        byLabel.set(key, m);
      }

      // Print compact table for diagnostic inspection
      const summaryLines: string[] = [];
      for (let mNum = 1; mNum <= 31; mNum += 1) {
        const w = rep.moves[(mNum - 1) * 2];
        const b = rep.moves[(mNum - 1) * 2 + 1];
        summaryLines.push(
          `${String(mNum).padStart(2, ' ')}. ${(w.san + ' [' + w.quality + ']').padEnd(18, ' ')} | ${b.san} [${b.quality}]`,
        );
      }
      console.info('\n=== SOSANH.PNG BENCHMARK ===\n' + summaryLines.join('\n'));

      // 1. Opening Book transposition (1. d4 c5 2. e4 cxd4 3. Nf3)
      expect(byLabel.get('3. Nf3')?.quality).toBe('book');

      // 2. Miss (✖ Bỏ lỡ): 6. Qd5 misses tactical capture 6. Nxe5!
      expect(byLabel.get('6. Qd5')?.quality).toBe('miss');

      // 3. Horizon noise eliminated on quiet middlegame moves (never false Mistake/Blunder)
      expect(byLabel.get('8. Nd3')?.quality).not.toBe('mistake');
      expect(['excellent', 'good', 'best', 'inaccuracy']).toContain(byLabel.get('11. h4')?.quality);
      expect(['excellent', 'good', 'best']).toContain(byLabel.get('11... O-O-O')?.quality);
      expect(['excellent', 'good', 'best']).toContain(byLabel.get('12. Qg5')?.quality);

      // 4. Genuine Brilliant (!!) sacrifices vs Deflection / Standing-Offer / Already-Winning exclusions
      expect(byLabel.get('14. Ba3')?.quality).not.toBe('brilliant');
      expect(byLabel.get('19... Rxg4')?.quality).toBe('brilliant');
      expect(byLabel.get('20... Rxe4')?.quality).toBe('brilliant');
      expect(byLabel.get('21... Rf8')?.quality).toBe('best');
      expect(byLabel.get('22... Rxf3+')?.quality).toBe('brilliant');
      expect(byLabel.get('29... Re1+')?.quality).not.toBe('brilliant');

      // 5. Genuine Great (!) turning-point / only-winning moves vs trivial mate-in-1 / already-winning exclusions
      expect(byLabel.get('13... Nf6')?.quality).toBe('great');
      expect(byLabel.get('30... Qg3+')?.quality).toBe('great');
      expect(byLabel.get('23... Ne5+')?.quality).not.toBe('great');
      expect(byLabel.get('31... Qg2#')?.quality).toBe('best');

      // 6. Mistakes (?) accurately detected via Reverse-TT propagation
      expect(byLabel.get('19. g4')?.quality).toBe('mistake');
      expect(['mistake', 'blunder']).toContain(byLabel.get('20. Qf6')?.quality);
      expect(['mistake', 'inaccuracy']).toContain(byLabel.get('21. Qf7')?.quality);
      expect(byLabel.get('24. Kf2')?.quality).toBe('mistake');
    } finally {
      shutdownStockfishAdapter();
    }
  }, 90000);
});
