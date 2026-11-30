// Chess helpers shared with the website (src/lib/chessUtils.ts there), minus the engine ones.
import { Chess, type Move, type Square } from "chess.js";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/** Position identity ignoring move counters — used for book lookups. */
export function fenKey(fen: string): string {
  return fen.split(" ").slice(0, 4).join(" ");
}


export function uciToMove(uci: string): { from: Square; to: Square; promotion?: string } {
  return {
    from: uci.slice(0, 2) as Square,
    to: uci.slice(2, 4) as Square,
    promotion: uci.length > 4 ? uci[4] : undefined,
  };
}

export function moveToUci(m: Pick<Move, "from" | "to" | "promotion">): string {
  return `${m.from}${m.to}${m.promotion ?? ""}`;
}

/** Convert a UCI line to SAN moves (stops at the first illegal move). */
export function uciLineToSan(fen: string, uciMoves: string[], max = 99): string[] {
  const game = new Chess(fen);
  const out: string[] = [];
  for (const u of uciMoves.slice(0, max)) {
    try {
      out.push(game.move(uciToMove(u)).san);
    } catch {
      break;
    }
  }
  return out;
}

/** "12. Nf3 Nc6 13. Bb5" style text for SAN moves starting at the given FEN. */
export function formatLine(fen: string, sans: string[]): string {
  const parts = fen.split(" ");
  let moveNo = Number(parts[5] ?? 1);
  let white = parts[1] === "w";
  const out: string[] = [];
  sans.forEach((san, i) => {
    if (white) out.push(`${moveNo}. ${san}`);
    else out.push(i === 0 ? `${moveNo}... ${san}` : san);
    if (!white) moveNo++;
    white = !white;
  });
  return out.join(" ");
}

export function sanToUci(fen: string, san: string): string | null {
  try {
    const m = new Chess(fen).move(san);
    return moveToUci(m);
  } catch {
    return null;
  }
}

export function applyUci(fen: string, uci: string): { fen: string; san: string } | null {
  try {
    const g = new Chess(fen);
    const m = g.move(uciToMove(uci));
    return { fen: g.fen(), san: m.san };
  } catch {
    return null;
  }
}

/** Text diagram of the board for the AI coach (White at the bottom). */
export function boardAscii(fen: string): string {
  return new Chess(fen).ascii();
}

const SAN_RE = /\b(O-O(?:-O)?|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=?[QRBN])?|[a-h][1-8](?:=?[QRBN])?)[+#]?/g;

/** Find moves written in a message (e.g. "what if Nf6?") that are legal in this position. */
export function findLegalSanMentions(text: string, fen: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(SAN_RE)) {
    let token = m[1];
    if (/^[a-h][1-8][QRBN]$/.test(token)) token = token.slice(0, 2) + "=" + token[2];
    try {
      const mv = new Chess(fen).move(token);
      found.add(mv.san);
    } catch {
      /* not legal here */
    }
  }
  return [...found].slice(0, 4);
}

// ---------------------------------------------------------------------------
// Move classification (game review)
// ---------------------------------------------------------------------------

