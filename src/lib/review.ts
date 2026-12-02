// Game review for the app, the same maths as the website (src/lib/chessUtils.ts, ReviewPage):
// every position is analysed, each move is graded by the win chance it lost, the opening moves in
// the book are marked "book", and flagged moves are double-checked deeper.
import { Chess } from "chess.js";
import { OPENINGS, parseLine } from "../data/openings";
import { fenKey, uciLineToSan } from "./chessUtils";
import { CancelledError, type Analysis, type Engine, type Score } from "./engine";

/* ---------------------------------------------------------------- scores */

/** Win probability (0-100) for White, Lichess's published curve. */
export function winPercent(score: Score): number {
  if (score.type === "mate") return score.value > 0 ? 100 : 0;
  const cp = Math.max(-1500, Math.min(1500, score.value));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** A comparable number of centipawns (mates become huge). */
export function scoreToCp(score: Score): number {
  if (score.type === "cp") return score.value;
  const sign = score.value > 0 ? 1 : -1;
  return sign * (100000 - Math.abs(score.value) * 100);
}

export function formatScore(score: Score | null | undefined): string {
  if (!score) return "…";
  if (score.type === "mate") {
    if (Math.abs(score.value) < 1) return score.value > 0 ? "1-0" : "0-1";
    return `${score.value > 0 ? "" : "-"}M${Math.abs(score.value)}`;
  }
  const v = score.value / 100;
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}`;
}

/* ---------------------------------------------------------------- move grades */

export type MoveClass = "best" | "excellent" | "good" | "book" | "inaccuracy" | "mistake" | "blunder";

export const CLASS_META: Record<MoveClass, { label: string; color: string; symbol: string }> = {
  book: { label: "Book", color: "#a88865", symbol: "B" },
  best: { label: "Best", color: "#81b64c", symbol: "★" },
  excellent: { label: "Excellent", color: "#96bc4b", symbol: "!" },
  good: { label: "Good", color: "#95b776", symbol: "✓" },
  inaccuracy: { label: "Inaccuracy", color: "#f7c631", symbol: "?!" },
  mistake: { label: "Mistake", color: "#ffa459", symbol: "?" },
  blunder: { label: "Blunder", color: "#fa412d", symbol: "??" },
};
export const IS_ERROR = (c: MoveClass) => c === "inaccuracy" || c === "mistake" || c === "blunder";

/** Win chance lost by the mover, 0..100. */
export function winLoss(before: Score, after: Score, mover: "w" | "b"): number {
  const b = winPercent(before);
  const a = winPercent(after);
  return Math.max(0, mover === "w" ? b - a : a - b);
}

export function classify(loss: number, playedBest: boolean): MoveClass {
  if (playedBest || loss < 1) return "best";
  if (loss < 3) return "excellent";
  if (loss < 6) return "good";
  if (loss < 12) return "inaccuracy";
  if (loss < 22) return "mistake";
  return "blunder";
}

/** Per-move accuracy from win % lost (Lichess formula), 0..100. */
export function moveAccuracy(loss: number): number {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
}

/* ---------------------------------------------------------------- the opening book */

let book: Map<string, Map<string, boolean>> | null = null; // position -> san -> is a known mistake
function bookMoves(fen: string): Map<string, boolean> | undefined {
  if (!book) {
    book = new Map();
    for (const o of OPENINGS)
      for (const line of o.lines) {
        const g = new Chess();
        for (const m of parseLine(line.pgn)) {
          const key = fenKey(g.fen());
          let san: string;
          try {
            san = g.move(m.san).san;
          } catch {
            break;
          }
          const children = book.get(key) ?? new Map<string, boolean>();
          book.set(key, children);
          children.set(san, Boolean(children.get(san) || m.bad));
        }
      }
  }
  return book.get(fenKey(fen));
}

/* ---------------------------------------------------------------- a whole game */

export interface ReviewedMove {
  san: string;
  from: string;
  to: string;
  color: "w" | "b";
  fenBefore: string;
  fenAfter: string;
  cls: MoveClass;
  /** win chance lost, 0..100 */
  loss: number;
  /** the engine's best move in the position before (UCI) and its line (SAN) */
  bestUci: string | null;
  bestLine: string[];
  scoreAfter: Score;
}

export interface Review {
  headers: Record<string, string>;
  startFen: string;
  moves: ReviewedMove[];
  /** scores[i] = evaluation before move i (scores.length = moves.length + 1) */
  scores: Score[];
  accuracy: { w: number; b: number };
  mySide?: "w" | "b";
}

export class ReviewError extends Error {}

/** Reads a PGN; throws ReviewError with a message for the player. */
export function readGame(pgn: string): Chess {
  const g = new Chess();
  try {
    g.loadPgn(pgn.trim());
  } catch (e) {
    throw new ReviewError(`Couldn't read that game (${(e as Error).message}).`);
  }
  if (!g.history().length) throw new ReviewError("That game has no moves.");
  return g;
}

/**
 * Analyses every position, then double-checks the critical moments deeper. `onProgress` gets 0..1
 * and a note. Rejects with CancelledError if `cancelled()` turns true.
 */
export async function reviewGame(
  engine: Engine,
  pgn: string,
  opts: { depth?: number; side?: "w" | "b"; onProgress?: (p: number, note: string) => void; cancelled?: () => boolean } = {},
): Promise<Review> {
  const depth = opts.depth ?? 14;
  const g = readGame(pgn);
  const verbose = g.history({ verbose: true });
  const headers = g.getHeaders() as Record<string, string>;
  const startFen = verbose[0].before;
  const fens = [startFen, ...verbose.map((m) => m.after)];
  const check = () => {
    if (opts.cancelled?.()) throw new CancelledError();
  };

  const results: Analysis[] = [];
  for (let i = 0; i < fens.length; i++) {
    results.push(await engine.analyze(fens[i], { depth }));
    check();
    opts.onProgress?.((i + 1) / fens.length, `Checking every move… ${Math.round(((i + 1) / fens.length) * 100)}%`);
  }
  // shallow searches can miss deep tactics: look again, deeper, around every flagged move
  const sc = (i: number) => results[i].lines[0]?.score ?? ({ type: "cp", value: 0 } as Score);
  const flagged = new Set<number>();
  verbose.forEach((m, i) => {
    if (IS_ERROR(classify(winLoss(sc(i), sc(i + 1), m.color), m.from + m.to + (m.promotion ?? "") === results[i].bestMove))) {
      flagged.add(i);
      flagged.add(i + 1);
    }
  });
  let done = 0;
  for (const i of flagged) {
    results[i] = await engine.analyze(fens[i], { depth: depth + 4 });
    check();
    opts.onProgress?.(0.999, `Double-checking the critical moments… ${++done}/${flagged.size}`);
  }

  const scores = results.map((r) => r.lines[0]?.score ?? ({ type: "cp", value: 0 } as Score));
  let inBook = true;
  const moves: ReviewedMove[] = verbose.map((m, i) => {
    const before = results[i];
    const loss = winLoss(scores[i], scores[i + 1], m.color);
    let cls = classify(loss, m.from + m.to + (m.promotion ?? "") === before.bestMove);
    const known = bookMoves(m.before)?.get(m.san);
    if (inBook && i < 24 && known === false && loss < 6) cls = "book";
    else inBook = false;
    return {
      san: m.san,
      from: m.from,
      to: m.to,
      color: m.color,
      fenBefore: m.before,
      fenAfter: m.after,
      cls,
      loss,
      bestUci: before.bestMove,
      bestLine: uciLineToSan(m.before, before.lines[0]?.moves ?? [], 6),
      scoreAfter: scores[i + 1],
    };
  });
  const acc = (c: "w" | "b") => {
    const own = moves.filter((m) => m.color === c);
    return own.length ? own.reduce((s, m) => s + moveAccuracy(m.loss), 0) / own.length : 0;
  };
  return { headers, startFen, moves, scores, accuracy: { w: acc("w"), b: acc("b") }, mySide: opts.side };
}
