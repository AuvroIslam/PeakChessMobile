// Stockfish for the app. The website runs Stockfish 19 "lite" (WASM) in a Web Worker; React Native
// has no workers or WASM, so the app runs that same engine inside a hidden WebView
// (components/EngineHost.tsx) and talks UCI to it over text messages. The API matches the website's
// src/lib/engine.ts, so analysis code ports across unchanged.
//
// One engine for the whole app, started the first time a screen asks for it (useEngine).
import { useEffect, useState } from "react";
import { Chess } from "chess.js";

export type Score = { type: "cp" | "mate"; value: number }; // always from White's point of view

export interface PvLine {
  multipv: number;
  depth: number;
  score: Score;
  moves: string[]; // UCI
}

export interface Analysis {
  fen: string;
  depth: number;
  bestMove: string | null; // UCI
  lines: PvLine[]; // sorted by multipv
}

export interface AnalyzeOptions {
  depth?: number;
  movetime?: number;
  multipv?: number;
  /** 0..20, lower plays weaker moves (only meaningful for the move it returns). */
  skill?: number;
  /** Cancel anything queued or running and start this search immediately. */
  supersede?: boolean;
}

export class CancelledError extends Error {
  constructor() {
    super("cancelled");
  }
}

export class EngineError extends Error {}

interface Job {
  fen: string;
  blackToMove: boolean;
  opts: AnalyzeOptions;
  onInfo?: (a: Analysis) => void;
  resolve: (a: Analysis) => void;
  reject: (e: Error) => void;
  lines: Map<number, PvLine>;
  depth: number;
  cancelled: boolean;
}

/** Tiny non-zero magnitude used for "checkmate already on the board". */
export const MATE_DONE = 1e-6;

export class Engine {
  private send: ((cmd: string) => void) | null = null;
  private outbox: string[] = [];
  private queue: Job[] = [];
  private current: Job | null = null;
  private readyResolve: (() => void) | null = null;
  private ready: Promise<void>;
  private failed: string | null = null;

  constructor() {
    this.ready = this.newReady();
    this.boot();
  }

  private newReady() {
    return new Promise<void>((resolve) => {
      this.readyResolve = resolve;
    });
  }

  private boot() {
    this.post("uci");
    this.post("setoption name Hash value 16");
    this.post("isready");
  }

  /* ---------------------------------------------------- the host (EngineHost) side */

  /** The WebView is up: commands go to it from now on (anything sent earlier is flushed). */
  attach(send: (cmd: string) => void) {
    this.send = send;
    this.failed = null;
    for (const c of this.outbox.splice(0)) send(c);
  }

  /** The WebView went away (crashed, killed by Android). Running searches fail; the next attach starts over. */
  detach(reason = "The engine stopped.") {
    this.send = null;
    this.outbox = [];
    const err = new EngineError(reason);
    if (this.current) this.current.reject(err);
    this.current = null;
    for (const q of this.queue.splice(0)) q.reject(err);
    this.ready = this.newReady();
    this.boot();
  }

  /** The engine couldn't start at all (no internet on first use, WebView too old). */
  fail(reason: string) {
    this.failed = reason;
    this.detach(reason);
  }

  get error() {
    return this.failed;
  }

  /** After a failed start: try again (EngineHost reloads its WebView). */
  retry() {
    this.failed = null;
    retryHooks.forEach((cb) => cb());
  }

  /** Lines from the engine, one UCI line each. */
  feed(line: string) {
    if (line.startsWith("readyok")) {
      this.readyResolve?.();
      return;
    }
    this.onLine(line);
  }

  /* ---------------------------------------------------- the website's API */

  private post(cmd: string) {
    if (this.send) this.send(cmd);
    else this.outbox.push(cmd);
  }

  analyze(fen: string, opts: AnalyzeOptions = {}, onInfo?: (a: Analysis) => void): Promise<Analysis> {
    const terminal = terminalAnalysis(fen);
    if (terminal) return Promise.resolve(terminal);
    if (this.failed) return Promise.reject(new EngineError(this.failed));
    return new Promise((resolve, reject) => {
      const job: Job = { fen, blackToMove: fen.split(" ")[1] === "b", opts, onInfo, resolve, reject, lines: new Map(), depth: 0, cancelled: false };
      if (opts.supersede) this.cancelAll();
      this.queue.push(job);
      void this.pump();
    });
  }

  /** Cancel queued and running searches. Their promises reject with CancelledError. */
  cancelAll() {
    for (const q of this.queue) q.reject(new CancelledError());
    this.queue = [];
    if (this.current && !this.current.cancelled) {
      this.current.cancelled = true;
      this.post("stop");
    }
  }

  private async pump() {
    await this.ready;
    if (this.current || !this.queue.length) return;
    const job = this.queue.shift()!;
    this.current = job;
    const { opts } = job;
    this.post(`setoption name MultiPV value ${opts.multipv ?? 1}`);
    this.post(`setoption name Skill Level value ${opts.skill ?? 20}`);
    this.post(`position fen ${job.fen}`);
    if (opts.movetime) this.post(`go movetime ${opts.movetime}${opts.depth ? ` depth ${opts.depth}` : ""}`);
    else this.post(`go depth ${opts.depth ?? 14}`);
  }

  private snapshot(job: Job, bestMove: string | null): Analysis {
    const lines = [...job.lines.values()].sort((a, b) => a.multipv - b.multipv);
    return { fen: job.fen, depth: job.depth, bestMove: bestMove ?? lines[0]?.moves[0] ?? null, lines };
  }

  private onLine(line: string) {
    const job = this.current;
    if (!job) return;
    if (line.startsWith("info") && line.includes(" pv ") && !line.includes("bound")) {
      const depth = num(line, "depth");
      const multipv = num(line, "multipv") ?? 1;
      const cp = num(line, "score cp");
      const mate = num(line, "score mate");
      const pv = line.split(" pv ")[1]?.trim().split(/\s+/) ?? [];
      if (depth == null || (cp == null && mate == null)) return;
      const sign = job.blackToMove ? -1 : 1;
      const score: Score = mate != null ? { type: "mate", value: mate * sign } : { type: "cp", value: cp! * sign };
      job.lines.set(multipv, { multipv, depth, score, moves: pv });
      if (multipv === 1) job.depth = depth;
      if (!job.cancelled && job.onInfo && multipv === (job.opts.multipv ?? 1)) job.onInfo(this.snapshot(job, null));
    } else if (line.startsWith("bestmove")) {
      const best = line.split(/\s+/)[1];
      this.current = null;
      if (job.cancelled) job.reject(new CancelledError());
      else job.resolve(this.snapshot(job, best && best !== "(none)" ? best : null));
      void this.pump();
    }
  }
}

function num(line: string, key: string): number | null {
  const m = line.match(new RegExp(`\\b${key} (-?\\d+)`));
  return m ? Number(m[1]) : null;
}

/** Checkmate/stalemate positions: the engine has nothing to search, so answer directly. */
export function terminalAnalysis(fen: string): Analysis | null {
  let game: Chess;
  try {
    game = new Chess(fen);
  } catch {
    return null;
  }
  if (game.isCheckmate()) {
    const value = game.turn() === "w" ? -MATE_DONE : MATE_DONE;
    return { fen, depth: 0, bestMove: null, lines: [{ multipv: 1, depth: 0, score: { type: "mate", value }, moves: [] }] };
  }
  if (game.isDraw() || game.isStalemate()) {
    return { fen, depth: 0, bestMove: null, lines: [{ multipv: 1, depth: 0, score: { type: "cp", value: 0 }, moves: [] }] };
  }
  return null;
}

/* ---------------------------------------------------- one shared engine, started on first use */

let shared: Engine | null = null;
const wanted = new Set<() => void>();
const retryHooks = new Set<() => void>();
export function onEngineRetry(cb: () => void) {
  retryHooks.add(cb);
  return () => {
    retryHooks.delete(cb);
  };
}

/** The app's engine; asking for it makes EngineHost start the hidden WebView. */
export function getEngine(): Engine {
  if (!shared) {
    shared = new Engine();
    // later, not during the render of the screen that asked
    setTimeout(() => wanted.forEach((cb) => cb()), 0);
  }
  return shared;
}

/** For EngineHost: the engine once some screen has asked for it (null before). */
export function peekEngine(): Engine | null {
  return shared;
}
export function onEngineWanted(cb: () => void) {
  wanted.add(cb);
  return () => {
    wanted.delete(cb);
  };
}

/** The engine for a screen. Its searches are cancelled when the screen goes away. */
export function useEngine(): Engine {
  const [e] = useState(getEngine);
  useEffect(() => () => e.cancelAll(), [e]);
  return e;
}

/** Live, streaming analysis of a position (supersedes previous searches). */
export function useAnalysis(engine: Engine | null, fen: string, opts: { enabled?: boolean; multipv?: number; depth?: number } = {}) {
  const { enabled = true, multipv = 3, depth = 18 } = opts;
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [thinking, setThinking] = useState(false);
  useEffect(() => {
    setAnalysis(null);
    if (!engine || !enabled) {
      setThinking(false);
      return;
    }
    let alive = true;
    let lastPush = 0;
    const timer = setTimeout(() => {
      setThinking(true);
      engine
        .analyze(fen, { depth, multipv, supersede: true }, (a) => {
          const now = Date.now();
          if (alive && a.depth >= 6 && now - lastPush > 150) {
            lastPush = now;
            setAnalysis(a);
          }
        })
        .then((a) => {
          if (alive) {
            setAnalysis(a);
            setThinking(false);
          }
        })
        .catch(() => {
          if (alive) setThinking(false);
        });
    }, 120);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [engine, fen, enabled, multipv, depth]);
  return { analysis, thinking };
}
