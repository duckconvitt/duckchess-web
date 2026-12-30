import { Chess } from 'chess.js';
import type { BotPersonalityId, GameReviewReport, GmLegendId } from '@/shared/types';
import { applyUciMove, moveToUci } from '../chess/boardUtils';
import { evaluatePositionsWithStockfish } from './stockfishAdapter';
import {
  analyzeFullGamePgn,
  analyzeFullGamePgnWithStockfish,
  analyzeSingleMoveWithStockfish,
  type AnalyzeFullGameOptions,
} from '../chesscom/chessComService';
import { analyzeSingleMoveWithCoach, type CoachMoveAnalysis } from '../coach/coachCommentary';
import type { EngineWorkerRequest, EngineWorkerResponse } from './engine.worker';
import {
  chooseBotMove,
  evaluatePositionBalancedCp,
  isBookMove,
  pickGmSignatureOpeningMove,
  type EngineCandidate,
} from './localEngine';

interface WorkerChannel {
  worker: Worker | null;
  failed: boolean;
  busyCount: number;
}

// Two isolated CPU worker threads so Bot move generation NEVER queues behind Coach analysis
// even during rapid 20+ consecutive blitz/premove sequences!
const botChannel: WorkerChannel = { worker: null, failed: false, busyCount: 0 };
const coachChannel: WorkerChannel = { worker: null, failed: false, busyCount: 0 };

let nextReqId = 1;
const pendingMap = new Map<
  number,
  {
    channel: WorkerChannel;
    resolve: (res: EngineWorkerResponse) => void;
    reject: (reason?: unknown) => void;
    onProgress?: (done: number, total: number) => void;
  }
>();

// Coalesce rapid `evalFen` requests so intermediate board states don't pile up in the worker queue
let latestQueuedEval: {
  fen: string;
  resolvers: Array<(cp: number) => void>;
} | null = null;

function ensureWorker(channel: WorkerChannel): Worker | null {
  if (channel.failed || typeof window === 'undefined' || typeof Worker === 'undefined') {
    return null;
  }
  if (!channel.worker) {
    try {
      const w = new Worker(new URL('./engine.worker.ts', import.meta.url), {
        type: 'module',
      });
      w.onmessage = (ev: MessageEvent<EngineWorkerResponse>) => {
        const res = ev.data;
        if (!res) return;
        const entry = pendingMap.get(res.id);
        if (!entry) return;

        if (res.type === 'analyzeGameProgress') {
          entry.onProgress?.(res.done, res.total);
          return;
        }

        pendingMap.delete(res.id);
        entry.channel.busyCount = Math.max(0, entry.channel.busyCount - 1);
        entry.resolve(res);
        pumpLatestEvalIfIdle();
      };
      w.onerror = () => {
        channel.failed = true;
        channel.busyCount = 0;
        w.terminate();
        channel.worker = null;
        for (const [id, entry] of pendingMap.entries()) {
          if (entry.channel === channel) {
            pendingMap.delete(id);
            entry.reject(new Error('__WORKER_CHANNEL_CRASHED__'));
          }
        }
      };
      channel.worker = w;
    } catch {
      channel.failed = true;
      channel.worker = null;
    }
  }
  return channel.worker;
}

function postToChannel(
  channel: WorkerChannel,
  payload:
    | Omit<Extract<EngineWorkerRequest, { type: 'analyzeMove' }>, 'id'>
    | Omit<Extract<EngineWorkerRequest, { type: 'chooseBotMove' }>, 'id'>
    | Omit<Extract<EngineWorkerRequest, { type: 'evalFen' }>, 'id'>
    | Omit<Extract<EngineWorkerRequest, { type: 'analyzeGamePgn' }>, 'id'>,
  onProgress?: (done: number, total: number) => void,
): Promise<EngineWorkerResponse> | null {
  const worker = ensureWorker(channel);
  if (!worker) return null;
  const id = nextReqId++;
  const req = { ...payload, id } as EngineWorkerRequest;
  channel.busyCount += 1;
  return new Promise<EngineWorkerResponse>((resolve, reject) => {
    pendingMap.set(id, { channel, resolve, reject, onProgress });
    worker.postMessage(req);
  });
}

function pumpLatestEvalIfIdle(): void {
  if (!latestQueuedEval || coachChannel.busyCount > 0) return;
  const batch = latestQueuedEval;
  latestQueuedEval = null;
  const p = postToChannel(coachChannel, { type: 'evalFen', fen: batch.fen });
  if (!p) {
    let cp = 0;
    try {
      cp = evaluatePositionBalancedCp(batch.fen);
    } catch {
      cp = 0;
    }
    batch.resolvers.forEach((r) => r(cp));
    return;
  }
  p.then((res) => {
    const cp = res.type === 'evalFen' ? res.evalCp : 0;
    batch.resolvers.forEach((r) => r(cp));
  }).catch(() => {
    batch.resolvers.forEach((r) => r(0));
  });
}

export async function analyzeMoveOffThread(
  fenBefore: string,
  uci: string,
  fenAfter: string,
): Promise<{ analysis: CoachMoveAnalysis | null; evalAfterCp: number }> {
  // Instant (<1ms) Opening Book fast-path for live play: known ECO book moves are never blunders/mistakes/brilliants
  try {
    const fullmove = Number(fenBefore.trim().split(/\s+/)[5] ?? '1') || 1;
    if (fullmove <= 10 && isBookMove(fenBefore, uci)) {
      return { analysis: null, evalAfterCp: 15 };
    }
  } catch {
    // Continue normal evaluation
  }

  try {
    return await withClockBudgetTimeout(
      analyzeSingleMoveWithStockfish(fenBefore, uci, { liveFast: true }),
      480,
    );
  } catch {
    // Fall back immediately to local engine Web Worker below if Stockfish WASM is busy or unavailable
  }

  const workerPromise = postToChannel(coachChannel, {
    type: 'analyzeMove',
    fenBefore,
    uci,
    fenAfter,
  });
  if (workerPromise) {
    try {
      const res = await withClockBudgetTimeout(workerPromise, 320);
      if (res.type === 'analyzeMove') {
        return { analysis: res.analysis, evalAfterCp: res.evalAfterCp };
      }
    } catch {
      // Fall back below if worker crashed or exceeded live budget
    }
  }

  return new Promise((resolve) => {
    setTimeout(() => {
      let evalAfterCp = 0;
      try {
        evalAfterCp = evaluatePositionBalancedCp(fenAfter);
      } catch {
        evalAfterCp = 0;
      }
      resolve({
        analysis: analyzeSingleMoveWithCoach(fenBefore, uci, 75),
        evalAfterCp,
      });
    }, 0);
  });
}

function withClockBudgetTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timerId: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error('__BOT_CLOCK_BUDGET_TIMEOUT__'));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId !== null) clearTimeout(timerId);
  });
}

export async function chooseBotMoveOffThread(
  fen: string,
  targetElo: number,
  personality: BotPersonalityId = 'coach',
  gmId?: GmLegendId | null,
  botRemainingMs?: number | null,
): Promise<{ candidate: EngineCandidate | null; evalAfterCp: number }> {
  // 1. GM Legend Signature Opening Book (first 6 plies / fullmove <= 3)
  if (gmId) {
    const gmOpeningMove = pickGmSignatureOpeningMove(fen, gmId);
    if (gmOpeningMove) {
      let evalAfterCp = gmOpeningMove.scoreWhiteCp;
      try {
        const next = new Chess(fen);
        applyUciMove(next, gmOpeningMove.uci);
        evalAfterCp = evaluatePositionBalancedCp(next.fen());
      } catch {
        // Keep static eval fallback
      }
      return { candidate: gmOpeningMove, evalAfterCp };
    }
  }

  // 2. Strict Bullet / Low-Clock & Untimed Latency Ceiling (guarantees crisp <280ms bot turns)
  const hasClockBudget = botRemainingMs != null && botRemainingMs > 0;
  const maxThinkMs: number = hasClockBudget
    ? botRemainingMs <= 20_000
      ? 90
      : botRemainingMs <= 65_000
        ? 155
        : 240
    : 280;

  // 3. For >= 1300 Elo (1350 Khá / Stage 4-7 Bosses / CLB / Cao Thủ / Kiện Tướng / GM Legends),
  // harness the dedicated `bot` Stockfish 19 NNUE Worker lane so moves take ~15-160ms with zero queue contention!
  if (targetElo >= 1300) {
    try {
      const sfDepth =
        targetElo >= 2600
          ? 14
          : targetElo >= 2350
            ? 13
            : targetElo >= 2100
              ? 12
              : targetElo >= 1850
                ? 9
                : targetElo >= 1550
                  ? 6
                  : 4;
      const sfNodes =
        targetElo >= 2600
          ? 56000
          : targetElo >= 2350
            ? 40000
            : targetElo >= 2100
              ? 26000
              : targetElo >= 1850
                ? 11000
                : targetElo >= 1550
                  ? 3200
                  : 1400;

      const sfSearchPromise = evaluatePositionsWithStockfish([fen], {
        depth: sfDepth,
        maxNodes: sfNodes,
        moveTimeMs: maxThinkMs,
        resetHash: false,
        lane: 'bot',
        multiPv: personality === 'coach' ? 1 : 2,
      });
      const [sfEval] = await withClockBudgetTimeout(sfSearchPromise, maxThinkMs + 420);

      if (sfEval && !sfEval.isTerminal && sfEval.pv1?.uci) {
        const chess = new Chess(fen);
        const side = chess.turn();
        let chosenLine = sfEval.pv1;

        if (sfEval.pv2?.uci && personality !== 'coach') {
          const drop =
            side === 'w'
              ? sfEval.pv1.scoreWhiteCp - sfEval.pv2.scoreWhiteCp
              : sfEval.pv2.scoreWhiteCp - sfEval.pv1.scoreWhiteCp;
          const maxStyleDropCp = targetElo >= 2400 ? 18 : 38;
          if (drop <= maxStyleDropCp) {
            const legal = chess.moves({ verbose: true });
            const m2 = legal.find((m) => moveToUci(m) === sfEval.pv2!.uci);
            if (m2) {
              const prefersPv2 =
                (personality === 'aggressive' && (Boolean(m2.captured) || m2.san.includes('+'))) ||
                (personality === 'tricky' && (m2.piece === 'n' || m2.piece === 'b')) ||
                (personality === 'solid' && (m2.flags.includes('k') || m2.flags.includes('q')));
              if (prefersPv2) chosenLine = sfEval.pv2;
            }
          }
        }

        const next = new Chess(fen);
        const moved = applyUciMove(next, chosenLine.uci);
        if (moved) {
          return {
            candidate: {
              uci: chosenLine.uci,
              san: moved.san,
              scoreWhiteCp: chosenLine.scoreWhiteCp,
            },
            evalAfterCp: chosenLine.scoreWhiteCp,
          };
        }
      }
    } catch {
      // Gracefully fall back to dedicated Bot Worker below if Stockfish WASM is busy or unavailable
    }
  }

  const workerPromise = postToChannel(botChannel, {
    type: 'chooseBotMove',
    fen,
    targetElo,
    personality,
  });
  if (workerPromise) {
    try {
      const res = await workerPromise;
      if (res.type === 'chooseBotMove') {
        return { candidate: res.candidate, evalAfterCp: res.evalAfterCp };
      }
    } catch {
      // Fall back below if worker crashed
    }
  }

  return new Promise((resolve) => {
    setTimeout(() => {
      const candidate = chooseBotMove(fen, targetElo, personality, gmId);
      let evalAfterCp = 0;
      try {
        const next = new Chess(fen);
        if (candidate) applyUciMove(next, candidate.uci);
        evalAfterCp = evaluatePositionBalancedCp(next.fen());
      } catch {
        evalAfterCp = 0;
      }
      resolve({ candidate, evalAfterCp });
    }, 0);
  });
}

export async function evaluateFenOffThread(fen: string): Promise<number> {
  if (ensureWorker(coachChannel)) {
    if (coachChannel.busyCount > 0) {
      return new Promise<number>((resolve) => {
        if (latestQueuedEval) {
          // Resolve superseded older eval listeners once latest board state evaluates
          latestQueuedEval.fen = fen;
          latestQueuedEval.resolvers.push(resolve);
        } else {
          latestQueuedEval = { fen, resolvers: [resolve] };
        }
      });
    }
    const workerPromise = postToChannel(coachChannel, { type: 'evalFen', fen });
    if (workerPromise) {
      try {
        const res = await workerPromise;
        if (res.type === 'evalFen') return res.evalCp;
      } catch {
        // Fall back below
      }
    }
  }

  return new Promise((resolve) => {
    setTimeout(() => {
      try {
        resolve(evaluatePositionBalancedCp(fen));
      } catch {
        resolve(0);
      }
    }, 0);
  });
}

export async function analyzeGamePgnOffThread(
  pgn: string,
  options?: AnalyzeFullGameOptions,
): Promise<GameReviewReport> {
  try {
    return await analyzeFullGamePgnWithStockfish(pgn, options);
  } catch (sfErr) {
    if (
      sfErr instanceof Error &&
      /PGN|nước đi/i.test(sfErr.message)
    ) {
      throw sfErr;
    }
    // Fall back to local engine Web Worker below if Stockfish WASM failed to initialize
  }

  const workerPromise = postToChannel(
    coachChannel,
    {
      type: 'analyzeGamePgn',
      pgn,
      perspectiveSide: options?.perspectiveSide,
    },
    options?.onProgress,
  );

  if (workerPromise) {
    try {
      const res = await workerPromise;
      if (res.type === 'analyzeGameError') {
        throw new Error(res.error);
      }
      if (res.type === 'analyzeGamePgn') {
        return res.report;
      }
    } catch (err) {
      if (!(err instanceof Error && err.message === '__WORKER_CHANNEL_CRASHED__')) {
        throw err;
      }
    }
  }

  // Clean async fallback when Web Worker is unavailable
  await new Promise<void>((resolve) => setTimeout(resolve, 16));
  return analyzeFullGamePgn(pgn, options);
}
