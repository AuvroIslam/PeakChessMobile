// The opening book (the website's src/lib/explorer.ts): every position reached by the lines in
// src/data/openings.ts and the moves played from it, plus the Lichess explorer through the
// PeakChess API (the server holds the Lichess token; the app sends a plain request).
import { Chess } from "chess.js";
import { OPENINGS, parseLine, type LineKind } from "../../data/openings";
import { fenKey, sanToUci } from "../../lib/chessUtils";
import { apiUrl } from "../../lib/api";

export interface BookMove {
  san: string;
  weight: number;
  note?: string;
  bad?: boolean;
  kind: LineKind;
  lines: { openingId: string; lineId: string; name: string }[];
}

type Tree = Map<string, Map<string, BookMove>>;

function buildTree(filter?: string): Tree {
  const tree: Tree = new Map();
  for (const o of OPENINGS) {
    if (filter && o.id !== filter) continue;
    for (const line of o.lines) {
      const g = new Chess();
      for (const m of parseLine(line.pgn)) {
        const key = fenKey(g.fen());
        let mv;
        try {
          mv = g.move(m.san);
        } catch {
          break;
        }
        const children = tree.get(key) ?? new Map<string, BookMove>();
        tree.set(key, children);
        const existing = children.get(mv.san);
        const ref = { openingId: o.id, lineId: line.id, name: line.name };
        if (existing) {
          existing.weight = Math.max(existing.weight, line.weight);
          existing.note ??= m.note;
          if (m.bad) existing.bad = true;
          if (line.kind === "main") existing.kind = "main";
          existing.lines.push(ref);
        } else {
          children.set(mv.san, { san: mv.san, weight: line.weight, note: m.note, bad: m.bad, kind: line.kind, lines: [ref] });
        }
      }
    }
  }
  return tree;
}

const perOpening = new Map<string, Tree>();

/** Book moves from this position in one opening, good moves first, then by weight. */
export function bookMoves(fen: string, openingId: string): BookMove[] {
  if (!perOpening.has(openingId)) perOpening.set(openingId, buildTree(openingId));
  const children = perOpening.get(openingId)!.get(fenKey(fen));
  if (!children) return [];
  return [...children.values()].sort((a, b) => Number(Boolean(a.bad)) - Number(Boolean(b.bad)) || b.weight - a.weight);
}

/** Weighted random choice; mistakes ("bad" moves) are picked rarely, to set up traps. */
export function pickWeighted<T extends { weight: number }>(items: T[]): T | null {
  const total = items.reduce((s, i) => s + i.weight, 0);
  if (!total) return null;
  let r = Math.random() * total;
  for (const i of items) {
    r -= i.weight;
    if (r <= 0) return i;
  }
  return items[items.length - 1];
}

// ---------------------------------------------------------------------------
// Lichess explorer, club ratings (1400-2000), through the PeakChess API
// ---------------------------------------------------------------------------

export interface ExplorerMove {
  uci: string;
  san: string;
  white: number;
  draws: number;
  black: number;
}

export interface ExplorerResult {
  available: boolean;
  total?: number;
  moves?: ExplorerMove[];
}

const CLUB_RATINGS = "1400,1600,1800";
const cache = new Map<string, Promise<ExplorerResult>>();

export function fetchExplorer(fen: string): Promise<ExplorerResult> {
  const key = fenKey(fen);
  let p = cache.get(key);
  if (!p) {
    p = fetch(apiUrl(`/api/explorer?fen=${encodeURIComponent(fen)}&ratings=${CLUB_RATINGS}`))
      .then((r): ExplorerResult | Promise<ExplorerResult> => (r.ok ? (r.json() as Promise<ExplorerResult>) : { available: false }))
      // Lichess writes castling as king-takes-rook (e1h1); normalise every move to standard UCI via its SAN.
      .then((res): ExplorerResult => (res.moves ? { ...res, moves: res.moves.map((m) => ({ ...m, uci: sanToUci(fen, m.san) ?? m.uci })) } : res))
      .catch(() => ({ available: false }));
    p.then((res) => {
      if (!res.available) cache.delete(key);
    });
    cache.set(key, p);
  }
  return p;
}

export function movesTotal(m: ExplorerMove) {
  return m.white + m.draws + m.black;
}
