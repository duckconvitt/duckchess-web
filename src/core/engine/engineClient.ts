import { Chess } from 'chess.js';
import type { GameReviewReport } from '@/shared/types';
import { applyUciMove } from '../chess/boardUtils';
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
  try {
    return await analyzeSingleMoveWithStockfish(fenBefore, uci, { liveFast: true });
  } catch {
    // Fall back to local engine Web Worker below if Stockfish WASM is unavailable
  }

  const workerPromise = postToChannel(coachChannel, {
    type: 'analyzeMove',
    fenBefore,
    uci,
    fenAfter,
  });
  if (workerPromise) {
    try {
      const res = await workerPromise;
      if (res.type === 'analyzeMove') {
        return { analysis: res.analysis, evalAfterCp: res.evalAfterCp };
      }
    } catch {
      // Fall back below if worker crashed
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
        analysis: analyzeSingleMoveWithCoach(fenBefore, uci),
        evalAfterCp,
      });
    }, 0);
  });
}

export async function chooseBotMoveOffThread(
  fen: string,
  targetElo: number,
): Promise<{ candidate: EngineCandidate | null; evalAfterCp: number }> {
  const workerPromise = postToChannel(botChannel, {
    type: 'chooseBotMove',
    fen,
    targetElo,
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
      const candidate = chooseBotMove(fen, targetElo);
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
