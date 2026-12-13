import { Chess } from 'chess.js';
import { mateMovesToWhiteCp } from './seeAndWinProb';

export interface StockfishPvLine { uci: string; scoreWhiteCp: number; mateWhite: number | null; depth: number; pv: string[]; }
export interface StockfishPositionEval {
  fen: string; turn: 'w' | 'b'; isTerminal: boolean; isCheckmate: boolean;
  legalMoveCount: number; pv1: StockfishPvLine; pv2: StockfishPvLine | null;
}

interface UciTransport {
  send: (cmd: string) => void;
  setLineHandler: (handler: ((line: string) => void) | null) => void;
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

let activeTransport: UciTransport | null = null;
let initPromise: Promise<UciTransport> | null = null;
let requestQueue: Promise<unknown> = Promise.resolve();

async function createTransport(): Promise<UciTransport> {
  if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
    const worker = new Worker('/stockfish/stockfish-19-lite-single.js');
    let lineHandler: ((line: string) => void) | null = null;
    worker.onmessage = (ev: MessageEvent<unknown>) => {
      const text = typeof ev.data === 'string' ? ev.data : String(ev.data ?? '');
      for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (line && lineHandler) lineHandler(line);
      }
    };
    worker.onerror = () => { activeTransport = null; initPromise = null; };
    return {
      send: (cmd) => worker.postMessage(cmd),
      setLineHandler: (h) => { lineHandler = h; },
      setIdle: () => {},
      dispose: () => {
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
  child.on('exit', () => { activeTransport = null; initPromise = null; });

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
    t.setLineHandler((line) => {
      if (line === token || line.startsWith(`${token} `)) {
        clearTimeout(timer);
        t.setLineHandler(null);
        resolve();
      }
    });
    for (const cmd of cmds) t.send(cmd);
  });
}

async function ensureReadyEngine(): Promise<UciTransport> {
  if (activeTransport) return activeTransport;
  if (!initPromise) {
    initPromise = (async () => {
      const t = await createTransport();
      t.setIdle(false);
      await waitForToken(t, ['uci'], 'uciok', 4000);
      await waitForToken(
        t,
        ['setoption name Threads value 1', 'setoption name Hash value 32', 'setoption name MultiPV value 2', 'isready'],
        'readyok',
        3000,
      );
      activeTransport = t;
      return t;
    })().catch((err) => {
      initPromise = null; activeTransport = null; throw err;
    });
  }
  return initPromise;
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

    t.setLineHandler((line) => {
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
    });

    t.send(`position fen ${fen}`);
    const goCmd =
      maxNodes > 0
        ? `go depth ${depth} nodes ${maxNodes}`
        : `go depth ${depth} movetime ${moveTimeMs ?? 125}`;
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
    onPositionDone?: (idx: number, total: number) => void;
  },
): Promise<StockfishPositionEval[]> {
  const depth = options?.depth ?? 13;
  const maxNodes = options?.maxNodes ?? 42000;
  const moveTimeMs = options?.moveTimeMs;
  const resetHash = options?.resetHash ?? true;
  const reverseTraversal = options?.reverseTraversal ?? fens.length > 2;
  const job = requestQueue.then(async () => {
    const t = await ensureReadyEngine();
    t.setIdle(false);
    try {
      if (resetHash) {
        await waitForToken(t, ['ucinewgame', 'isready'], 'readyok', 2500);
      } else {
        await waitForToken(t, ['isready'], 'readyok', 1500);
      }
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
  requestQueue = job.catch(() => undefined);
  return job;
}

export function shutdownStockfishAdapter(): void {
  activeTransport?.dispose();
  activeTransport = null;
  initPromise = null;
}
