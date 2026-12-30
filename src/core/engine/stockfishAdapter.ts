import { Chess } from 'chess.js';
import { mateMovesToWhiteCp } from './seeAndWinProb';

export interface StockfishPvLine { uci: string; scoreWhiteCp: number; mateWhite: number | null; depth: number; pv: string[]; }
export interface StockfishPositionEval {
  fen: string; turn: 'w' | 'b'; isTerminal: boolean; isCheckmate: boolean;
  legalMoveCount: number; pv1: StockfishPvLine; pv2: StockfishPvLine | null;
}

interface UciTransport {
  send: (cmd: string) => void;
  setLineHandler: (
    handler: ((line: string) => void) | null,
    onError?: ((err: Error) => void) | null,
  ) => void;
  setIdle: (idle: boolean) => void;
  dispose: () => void;
}
interface NodeStreamLike {
  on: (evt: string, cb: (c: unknown) => void) => void; write?: (d: string) => void;
  end?: () => void; destroy?: () => void; unref?: () => void; ref?: () => void;
  _handle?: { unref?: () => void; ref?: () => void };
}
interface NodeChildLike {
  stdin: NodeStreamLike | null; stdout: NodeStreamLike | null;
  on: (evt: string, cb: (...a: unknown[]) => void) => void; kill: () => void; unref?: () => void; ref?: () => void;
}

const NODE_SF_BOOTSTRAP =
  'const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),rl=require("node:readline"),{createRequire}=require("node:module");' +
  'const f=process.argv[1],d=path.dirname(f),req=createRequire(f),m={exports:{}},c=fs.readFileSync(f,"utf8");' +
  'vm.runInThisContext("(function(exports,require,module,__filename,__dirname){"+c+"\\n})",{filename:f})(m.exports,req,m,f,d);' +
  'const e=m.exports();rl.createInterface({input:process.stdin,crlfDelay:Infinity}).on("line",(l)=>{const s=l.trim();if(!s)return;e.processCommand(s);if(s==="quit")process.exit(0);});';

interface StockfishLaneState {
  activeTransport: UciTransport | null;
  initPromise: Promise<UciTransport> | null;
  requestQueue: Promise<unknown>;
  currentMultiPv: 1 | 2;
  failedUntilMs: number;
}

const analysisLane: StockfishLaneState = {
  activeTransport: null,
  initPromise: null,
  requestQueue: Promise.resolve(),
  currentMultiPv: 2,
  failedUntilMs: 0,
};

const botLane: StockfishLaneState = {
  activeTransport: null,
  initPromise: null,
  requestQueue: Promise.resolve(),
  currentMultiPv: 2,
  failedUntilMs: 0,
};

function selectLaneState(lane?: 'analysis' | 'bot'): StockfishLaneState {
  // In browser Web Workers, isolate Bot moves into a dedicated Stockfish Worker so Game Review / Coach
  // analysis NEVER blocks bot replies; in Node.js test runners, reuse one child process cleanly.
  if (lane === 'bot' && typeof window !== 'undefined' && typeof Worker !== 'undefined') {
    return botLane;
  }
  return analysisLane;
}

async function createTransport(laneState: StockfishLaneState): Promise<UciTransport> {
  if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
    const worker = new Worker('/stockfish/stockfish-19-lite-single.js?v=20261230c');
    let lineHandler: ((line: string) => void) | null = null;
    let errorHandler: ((err: Error) => void) | null = null;
    worker.onmessage = (ev: MessageEvent<unknown>) => {
      const text = typeof ev.data === 'string' ? ev.data : String(ev.data ?? '');
      for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (line && lineHandler) lineHandler(line);
      }
    };
    worker.onerror = (ev) => {
      ev.preventDefault?.();
      laneState.activeTransport = null;
      laneState.initPromise = null;
      laneState.failedUntilMs = Date.now() + 20_000;
      const eh = errorHandler;
      lineHandler = null;
      errorHandler = null;
      try { worker.terminate(); } catch { /* ignore */ }
      eh?.(new Error('Stockfish WASM Worker error'));
    };
    return {
      send: (cmd) => worker.postMessage(cmd),
      setLineHandler: (h, onErr = null) => {
        lineHandler = h;
        errorHandler = onErr;
      },
      setIdle: () => {},
      dispose: () => {
        lineHandler = null;
        errorHandler = null;
        try { worker.postMessage('quit'); } catch { /* ignore */ }
        worker.terminate();
      },
    };
  }

  const g = globalThis as unknown as { process?: { execPath?: string; cwd?: () => string } };
  if (!g.process?.execPath || !g.process?.cwd) throw new Error('Stockfish runtime unavailable.');

  const [cpMod, pathMod, fsMod] = ['node:child_process', 'node:path', 'node:fs'];
  const [{ spawn }, pathApi, fsApi] = (await Promise.all([
    import(/* @vite-ignore */ cpMod),
    import(/* @vite-ignore */ pathMod),
    import(/* @vite-ignore */ fsMod),
  ])) as [
    { spawn: (cmd: string, args: string[], opts: { stdio: ['pipe', 'pipe', 'ignore'] }) => NodeChildLike },
    { resolve: (...parts: string[]) => string },
    { existsSync: (p: string) => boolean },
  ];

  const sfPath = pathApi.resolve(g.process.cwd(), 'public/stockfish/stockfish-19-lite-single.js');
  if (!fsApi.existsSync(sfPath)) throw new Error(`Missing Stockfish WASM bundle at ${sfPath}`);

  const child = spawn(g.process.execPath, ['--input-type=commonjs', '-e', NODE_SF_BOOTSTRAP, sfPath], {
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  let lineHandler: ((line: string) => void) | null = null;
  let leftover = '';
  child.stdout?.on('data', (chunk: unknown) => {
    leftover += String(chunk);
    const lines = leftover.split(/\r?\n/);
    leftover = lines.pop() ?? '';
    for (const raw of lines) {
      const line = raw.trim();
      if (line && lineHandler) lineHandler(line);
    }
  });
  child.on('exit', () => { laneState.activeTransport = null; laneState.initPromise = null; });

  return {
    send: (cmd) => { child.stdin?.write?.(`${cmd}\n`); },
    setLineHandler: (h) => { lineHandler = h; },
    setIdle: (idle) => {
      const fn = idle ? 'unref' : 'ref';
      child[fn]?.();
      child.stdin?.[fn]?.(); child.stdin?._handle?.[fn]?.();
      child.stdout?.[fn]?.(); child.stdout?._handle?.[fn]?.();
    },
    dispose: () => {
      try { child.stdin?.write?.('quit\n'); child.stdin?.end?.(); } catch { /* ignore */ }
      child.stdout?.destroy?.();
      child.kill();
      child.unref?.();
    },
  };
}

function waitForToken(t: UciTransport, cmds: string[], token: string, timeoutMs: number): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      t.setLineHandler(null);
      reject(new Error(`Stockfish timed out waiting for ${token}`));
    }, timeoutMs);
    t.setLineHandler(
      (line) => {
        if (line === token || line.startsWith(`${token} `)) {
          clearTimeout(timer);
          t.setLineHandler(null);
          resolve();
        }
      },
      (err) => {
        clearTimeout(timer);
        t.setLineHandler(null);
        reject(err);
      },
    );
    for (const cmd of cmds) t.send(cmd);
  });
}

async function ensureReadyEngine(
  laneState: StockfishLaneState,
  initialMultiPv: 1 | 2 = 2,
): Promise<UciTransport> {
  if (laneState.activeTransport) return laneState.activeTransport;
  if (laneState.failedUntilMs > Date.now()) {
    throw new Error('Stockfish WASM temporarily backed off');
  }
  if (!laneState.initPromise) {
    laneState.initPromise = (async () => {
      let t: UciTransport | null = null;
      try {
        t = await createTransport(laneState);
        t.setIdle(false);
        await waitForToken(t, ['uci'], 'uciok', 2200);
        await waitForToken(
          t,
          [
            'setoption name Threads value 1',
            'setoption name Hash value 32',
            `setoption name MultiPV value ${initialMultiPv}`,
            'isready',
          ],
          'readyok',
          1800,
        );
        laneState.currentMultiPv = initialMultiPv;
        laneState.failedUntilMs = 0;
        laneState.activeTransport = t;
        return t;
      } catch (err) {
        t?.dispose();
        laneState.initPromise = null;
        laneState.activeTransport = null;
        laneState.failedUntilMs = Date.now() + 20_000;
        throw err;
      }
    })();
  }
  return laneState.initPromise;
}

function searchSingleFen(
  t: UciTransport,
  fen: string,
  turn: 'w' | 'b',
  legalMoveCount: number,
  depth: number,
  maxNodes: number,
  moveTimeMs?: number,
): Promise<StockfishPositionEval> {
  const sign = turn === 'w' ? 1 : -1;
  return new Promise<StockfishPositionEval>((resolve, reject) => {
    let pv1: StockfishPvLine | null = null;
    let pv2: StockfishPvLine | null = null;
    let settled = false;

    const finish = (bm?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      t.setLineHandler(null);
      const uci = bm && bm !== '(none)' ? bm : '';
      const finalPv1 = pv1 ?? { uci, scoreWhiteCp: 0, mateWhite: null, depth: 1, pv: uci ? [uci] : [] };
      resolve({ fen, turn, isTerminal: false, isCheckmate: false, legalMoveCount, pv1: finalPv1, pv2 });
    };

    const hardTimer = setTimeout(() => {
      try { t.send('stop'); } catch { /* ignore */ }
      setTimeout(() => {
        if (settled) return;
        if (pv1) finish();
        else { settled = true; t.setLineHandler(null); reject(new Error('Stockfish timed out (2500ms)')); }
      }, 80);
    }, 2500);

    t.setLineHandler(
      (line) => {
        if (line.startsWith('info ') && line.includes(' score ') && line.includes(' pv ')) {
          const dMatch = /\bdepth\s+(\d+)/.exec(line);
          const mpvMatch = /\bmultipv\s+(\d+)/.exec(line);
          const sMatch = /\bscore\s+(cp|mate)\s+(-?\d+)/.exec(line);
          const pvMatch = /\bpv\s+([a-h][1-8][a-h][1-8][qrbn]?(?:\s+[a-h][1-8][a-h][1-8][qrbn]?)*)/.exec(line);
          if (!dMatch || !sMatch || !pvMatch) return;
          const infoDepth = Number(dMatch[1]);
          const slot = mpvMatch ? Number(mpvMatch[1]) : 1;
          if (slot !== 1 && slot !== 2) return;
          const isBound = line.includes('upperbound') || line.includes('lowerbound');
          const prev = slot === 1 ? pv1 : pv2;
          if (prev && (infoDepth < prev.depth || (isBound && infoDepth === prev.depth))) return;

          const rawVal = Number(sMatch[2]);
          const pvMoves = pvMatch[1].trim().split(/\s+/);
          const mateWhite = sMatch[1] === 'mate' ? sign * rawVal : null;
          const scoreWhiteCp = sMatch[1] === 'mate'
            ? rawVal === 0 ? (turn === 'w' ? -90000 : 90000) : mateMovesToWhiteCp(mateWhite!)
            : sign * rawVal;
          const parsed: StockfishPvLine = { uci: pvMoves[0], scoreWhiteCp, mateWhite, depth: infoDepth, pv: pvMoves };
          if (slot === 1) pv1 = parsed; else pv2 = parsed;
        } else if (line.startsWith('bestmove ')) {
          finish(line.split(/\s+/)[1] ?? '');
        }
      },
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(hardTimer);
        t.setLineHandler(null);
        reject(err);
      },
    );

    t.send(`position fen ${fen}`);
    let goCmd = `go depth ${depth}`;
    if (maxNodes > 0) {
      goCmd += ` nodes ${maxNodes}`;
    }
    if (moveTimeMs !== undefined && moveTimeMs > 0) {
      goCmd += ` movetime ${moveTimeMs}`;
    } else if (maxNodes <= 0) {
      goCmd += ' movetime 125';
    }
    t.send(goCmd);
  });
}

export async function evaluatePositionsWithStockfish(
  fens: string[],
  options?: {
    depth?: number;
    maxNodes?: number;
    moveTimeMs?: number;
    resetHash?: boolean;
    reverseTraversal?: boolean;
    lane?: 'analysis' | 'bot';
    multiPv?: 1 | 2;
    onPositionDone?: (idx: number, total: number) => void;
  },
): Promise<StockfishPositionEval[]> {
  const depth = options?.depth ?? 13;
  const maxNodes = options?.maxNodes ?? 42000;
  const moveTimeMs = options?.moveTimeMs;
  const resetHash = options?.resetHash ?? true;
  const reverseTraversal = options?.reverseTraversal ?? fens.length > 2;
  const targetMultiPv: 1 | 2 = options?.multiPv ?? 2;
  const laneState = selectLaneState(options?.lane);
  const job = laneState.requestQueue.then(async () => {
    const t = await ensureReadyEngine(laneState, targetMultiPv);
    t.setIdle(false);
    try {
      const prepCmds: string[] = [];
      if (laneState.currentMultiPv !== targetMultiPv) {
        prepCmds.push(`setoption name MultiPV value ${targetMultiPv}`);
        laneState.currentMultiPv = targetMultiPv;
      }
      if (resetHash) {
        prepCmds.push('ucinewgame');
      }
      prepCmds.push('isready');
      await waitForToken(t, prepCmds, 'readyok', resetHash ? 2500 : 1500);
      const results = new Array<StockfishPositionEval>(fens.length);
      let completedCount = 0;
      const indices = reverseTraversal
        ? Array.from({ length: fens.length }, (_, k) => fens.length - 1 - k)
        : Array.from({ length: fens.length }, (_, k) => k);

      for (const i of indices) {
        const chess = new Chess(fens[i]);
        const turn = chess.turn();
        if (chess.isGameOver()) {
          const mated = chess.isCheckmate();
          const cp = mated ? (turn === 'w' ? -90000 : 90000) : 0;
          results[i] = {
            fen: fens[i], turn, isTerminal: true, isCheckmate: mated, legalMoveCount: 0,
            pv1: { uci: '', scoreWhiteCp: cp, mateWhite: mated ? 0 : null, depth: 0, pv: [] }, pv2: null,
          };
        } else {
          results[i] = await searchSingleFen(
            t,
            fens[i],
            turn,
            chess.moves().length,
            depth,
            maxNodes,
            moveTimeMs,
          );
        }
        completedCount += 1;
        options?.onPositionDone?.(completedCount, fens.length);
      }
      return results;
    } finally {
      t.setIdle(true);
    }
  });
  laneState.requestQueue = job.catch(() => undefined);
  return job;
}

export function shutdownStockfishAdapter(): void {
  for (const lane of [analysisLane, botLane]) {
    lane.activeTransport?.dispose();
    lane.activeTransport = null;
    lane.initPromise = null;
    lane.failedUntilMs = 0;
  }
}
