import { Chess } from 'chess.js';
import type { BotPersonalityId, GameReviewReport } from '@/shared/types';
import { applyUciMove } from '../chess/boardUtils';
import { analyzeFullGamePgn } from '../chesscom/chessComService';
import { analyzeSingleMoveWithCoach, type CoachMoveAnalysis } from '../coach/coachCommentary';
import {
  chooseBotMove,
  evaluatePositionBalancedCp,
  type EngineCandidate,
} from './localEngine';

export type EngineWorkerRequest =
  | {
      id: number;
      type: 'analyzeMove';
      fenBefore: string;
      uci: string;
      fenAfter: string;
    }
  | {
      id: number;
      type: 'chooseBotMove';
      fen: string;
      targetElo: number;
      personality?: BotPersonalityId;
    }
  | {
      id: number;
      type: 'evalFen';
      fen: string;
    }
  | {
      id: number;
      type: 'analyzeGamePgn';
      pgn: string;
      perspectiveSide?: 'w' | 'b';
    };

export type EngineWorkerResponse =
  | {
      id: number;
      type: 'analyzeMove';
      analysis: CoachMoveAnalysis | null;
      evalAfterCp: number;
    }
  | {
      id: number;
      type: 'chooseBotMove';
      candidate: EngineCandidate | null;
      evalAfterCp: number;
    }
  | {
      id: number;
      type: 'evalFen';
      evalCp: number;
    }
  | {
      id: number;
      type: 'analyzeGameProgress';
      done: number;
      total: number;
    }
  | {
      id: number;
      type: 'analyzeGamePgn';
      report: GameReviewReport;
    }
  | {
      id: number;
      type: 'analyzeGameError';
      error: string;
    };

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<EngineWorkerRequest>) => void) | null;
  postMessage: (msg: EngineWorkerResponse) => void;
};

ctx.onmessage = (ev: MessageEvent<EngineWorkerRequest>) => {
  const req = ev.data;
  if (!req) return;

  switch (req.type) {
    case 'analyzeMove': {
      let evalAfterCp = 0;
      try {
        evalAfterCp = evaluatePositionBalancedCp(req.fenAfter);
      } catch {
        evalAfterCp = 0;
      }
      const analysis = analyzeSingleMoveWithCoach(req.fenBefore, req.uci, 95);
      ctx.postMessage({
        id: req.id,
        type: 'analyzeMove',
        analysis,
        evalAfterCp,
      });
      break;
    }

    case 'chooseBotMove': {
      const candidate = chooseBotMove(req.fen, req.targetElo, req.personality ?? 'coach');
      let evalAfterCp = 0;
      try {
        const next = new Chess(req.fen);
        if (candidate) {
          applyUciMove(next, candidate.uci);
        }
        evalAfterCp = evaluatePositionBalancedCp(next.fen());
      } catch {
        evalAfterCp = 0;
      }
      ctx.postMessage({
        id: req.id,
        type: 'chooseBotMove',
        candidate,
        evalAfterCp,
      });
      break;
    }

    case 'evalFen': {
      let evalCp = 0;
      try {
        evalCp = evaluatePositionBalancedCp(req.fen);
      } catch {
        evalCp = 0;
      }
      ctx.postMessage({
        id: req.id,
        type: 'evalFen',
        evalCp,
      });
      break;
    }

    case 'analyzeGamePgn': {
      try {
        const report = analyzeFullGamePgn(req.pgn, {
          perspectiveSide: req.perspectiveSide,
          onProgress: (done, total) => {
            ctx.postMessage({
              id: req.id,
              type: 'analyzeGameProgress',
              done,
              total,
            });
          },
        });
        ctx.postMessage({
          id: req.id,
          type: 'analyzeGamePgn',
          report,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Không thể phân tích ván đấu.';
        ctx.postMessage({
          id: req.id,
          type: 'analyzeGameError',
          error: message,
        });
      }
      break;
    }
  }
};
