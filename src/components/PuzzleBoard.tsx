// A Lichess-style puzzle on the board (the website's PuzzleBoard.tsx): shows the setup move, lets the
// solver move, asks `onMove` for a verdict, plays the reply, and on a mistake flashes red and shows
// the solution. Used by the solo Puzzle Run (local judge) and by ranked matches (the server judges).
import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Chess, type Square } from "chess.js";
import { ARROW, Board, Piece, type BoardArrow } from "./Board";
import { applyUci } from "../lib/chessUtils";
import { playMoveSound, sounds } from "../lib/sound";
import { C } from "../theme";

export interface PuzzleVerdict {
  correct: boolean;
  /** the opponent's next move when the puzzle goes on */
  reply?: string;
  /** the puzzle is over (solved, or failed) */
  done: boolean;
  /** after a mistake: the moves that were right, from the position the mistake was made in */
  solution?: string[];
}

/**
 * setup: the opponent's setup move is being shown
 * solve: the solver's turn
 * checking: waiting for the verdict
 * reply: the opponent's answer is being played
 * solved: the puzzle is done and right
 * review: a mistake; the solution is being shown
 * failed: the solution has been shown
 */
export type PuzzlePhase = "setup" | "solve" | "checking" | "reply" | "solved" | "review" | "failed";

export interface PuzzleBoardProps {
  /** position before the setup move (the Lichess CSV FEN) */
  fen: string;
  /** the opponent's setup move (UCI); animated first */
  setup: string;
  onMove: (uci: string) => Promise<PuzzleVerdict>;
  onPhase?: (phase: PuzzlePhase) => void;
  /** called once the puzzle is over and its last animation has finished */
  onFinished?: (solved: boolean) => void;
  /** lock the board (time is up, match over) */
  disabled?: boolean;
  /** ms per move while the solution is shown after a mistake */
  reviewStepMs?: number;
}

type Mark = { from: string; to: string; tone: "good" | "bad" } | null;
type Pos = { fen: string; last: [string, string] | null };

const GOOD = "rgba(129, 182, 76, 0.75)";
const BAD = "rgba(255, 90, 71, 0.75)";
const PROMO: { p: string; label: string }[] = [
  { p: "q", label: "Queen" },
  { p: "r", label: "Rook" },
  { p: "b", label: "Bishop" },
  { p: "n", label: "Knight" },
];

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const sq = (uci: string): [string, string] => [uci.slice(0, 2), uci.slice(2, 4)];

/** The side that solves: the one to move after the setup move. */
export function solverSide(fen: string, setup: string): "white" | "black" {
  const turn = fen.split(" ")[1] === "b" ? "black" : "white";
  if (!setup) return turn;
  return turn === "white" ? "black" : "white";
}

/**
 * Plays a Lichess-style puzzle: shows the setup move, lets the solver move (click or drag),
 * asks `onMove` for a verdict, plays the reply, and on a mistake flashes red and shows the solution.
 */
export function PuzzleBoard({ fen, setup, onMove, onPhase, onFinished, disabled = false, reviewStepMs = 650, size }: PuzzleBoardProps & { size: number }) {
  const [pos, setPosState] = useState<Pos>({ fen, last: null });
  const posRef = useRef<Pos>(pos);
  const [phase, setPhase] = useState<PuzzlePhase>("setup");
  const [mark, setMark] = useState<Mark>(null);
  const [arrows, setArrows] = useState<BoardArrow[]>([]);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [flash, setFlash] = useState<"good" | "bad" | null>(null);
  // bumps on every new puzzle and on unmount, so stale timers and verdicts do nothing
  const live = useRef(0);
  const afterSetup = useRef(fen);
  const cbs = useRef({ onMove, onPhase, onFinished });
  cbs.current = { onMove, onPhase, onFinished };

  const orientation = useMemo(() => solverSide(fen, setup), [fen, setup]);

  function setPos(p: Pos) {
    posRef.current = p;
    setPosState(p);
  }

  useEffect(() => {
    cbs.current.onPhase?.(phase);
  }, [phase]);

  // new puzzle: show the start, then animate the setup move
  useEffect(() => {
    const token = ++live.current;
    setPos({ fen, last: null });
    setPhase("setup");
    setMark(null);
    setArrows([]);
    setPromo(null);
    setFlash(null);
    const r = setup ? applyUci(fen, setup) : null;
    afterSetup.current = r ? r.fen : fen;
    (async () => {
      if (r) {
        await sleep(420);
        if (live.current !== token) return;
        setPos({ fen: r.fen, last: sq(setup) });
        playMoveSound(r.san);
        await sleep(220);
        if (live.current !== token) return;
      }
      setPhase("solve");
    })();
    return () => {
      live.current++;
    };
  }, [fen, setup]);

  async function play(uci: string) {
    const token = live.current;
    const before = posRef.current.fen;
    const r = applyUci(before, uci);
    if (!r) return;
    setPos({ fen: r.fen, last: sq(uci) });
    playMoveSound(r.san);
    setPhase("checking");
    setMark(null);
    setArrows([]);

    let v: PuzzleVerdict;
    try {
      v = await cbs.current.onMove(uci);
    } catch {
      // no answer (connection lost): put the piece back so the move can be tried again
      if (live.current !== token) return;
      setPos({ fen: before, last: posRef.current.last });
      setPhase("solve");
      return;
    }
    if (live.current !== token) return;

    if (v.correct) {
      const [f, t] = sq(uci);
      setMark({ from: f, to: t, tone: "good" });
      if (v.reply) {
        setPhase("reply");
        await sleep(380);
        if (live.current !== token) return;
        const rr = applyUci(r.fen, v.reply);
        if (rr) {
          setMark(null);
          setPos({ fen: rr.fen, last: sq(v.reply) });
          playMoveSound(rr.san);
        }
        await sleep(200);
        if (live.current !== token) return;
      }
      if (v.done) {
        setFlash("good");
        setPhase("solved");
        sounds.success();
        await sleep(750);
        if (live.current !== token) return;
        cbs.current.onFinished?.(true);
      } else {
        setPhase("solve");
      }
      return;
    }

    // a mistake: red flash on the move, then take it back and show what was right
    const [f, t] = sq(uci);
    setMark({ from: f, to: t, tone: "bad" });
    setFlash("bad");
    setPhase("review");
    sounds.wrong();
    await sleep(650);
    if (live.current !== token) return;
    setMark(null);
    setFlash(null);
    const sol = v.solution ?? [];
    let start = before;
    if (sol.length && !applyUci(before, sol[0]) && applyUci(afterSetup.current, sol[0])) start = afterSetup.current;
    setPos({ fen: start, last: start === before ? posRef.current.last : setup ? sq(setup) : null });
    let cur = start;
    for (let i = 0; i < sol.length; i++) {
      const solverMove = i % 2 === 0;
      if (solverMove) {
        const [a, b] = sq(sol[i]);
        setArrows([{ from: a, to: b, color: ARROW.best }]);
        await sleep(Math.round(reviewStepMs * 0.7));
        if (live.current !== token) return;
      }
      const step = applyUci(cur, sol[i]);
      if (!step) break;
      cur = step.fen;
      setArrows([]);
      setPos({ fen: cur, last: sq(sol[i]) });
      if (solverMove) {
        const [a, b] = sq(sol[i]);
        setMark({ from: a, to: b, tone: "good" });
      } else setMark(null);
      playMoveSound(step.san);
      await sleep(reviewStepMs);
      if (live.current !== token) return;
    }
    setPhase("failed");
    await sleep(350);
    if (live.current !== token) return;
    cbs.current.onFinished?.(false);
  }

  function onBoardMove(from: Square, to: Square): boolean {
    if (phase !== "solve" || disabled) return false;
    const g = new Chess(posRef.current.fen);
    const piece = g.get(from);
    if (piece?.type === "p" && (to[1] === "8" || to[1] === "1")) {
      setPromo({ from, to });
      return false;
    }
    void play(from + to);
    return true;
  }

  const highlights = useMemo(() => {
    if (!mark) return undefined;
    const bg = mark.tone === "good" ? GOOD : BAD;
    return { [mark.from]: bg, [mark.to]: bg };
  }, [mark]);

  const canMove = phase === "solve" && !disabled;
  return (
    <View style={{ width: size, height: size }}>
      <Board fen={pos.fen} size={size} orientation={orientation} movable={canMove ? orientation : "none"} onMove={onBoardMove} lastMove={pos.last} highlights={highlights} arrows={arrows} />
      {flash && <View pointerEvents="none" style={[StyleSheet.absoluteFill, st.flash, { borderColor: flash === "good" ? C.green : C.red }]} />}
      <Modal transparent visible={!!promo} animationType="fade" onRequestClose={() => setPromo(null)}>
        <Pressable style={st.promoBack} onPress={() => setPromo(null)}>
          <View style={st.promoBox}>
            <Text style={st.promoTitle}>Promote to</Text>
            <View style={st.promoRow}>
              {PROMO.map((p) => (
                <Pressable
                  key={p.p}
                  accessibilityLabel={p.label}
                  style={st.promoBtn}
                  onPress={() => {
                    const m = promo;
                    setPromo(null);
                    if (m) void play(m.from + m.to + p.p);
                  }}
                >
                  <Piece code={(orientation === "white" ? "w" : "b") + p.p.toUpperCase()} size={56} />
                </Pressable>
              ))}
            </View>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  flash: { borderWidth: 4, borderRadius: 6 },
  promoBack: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  promoBox: { backgroundColor: C.table, borderRadius: 20, padding: 18, gap: 12, alignItems: "center" },
  promoTitle: { color: C.chalk, fontSize: 17, fontWeight: "700" },
  promoRow: { flexDirection: "row", gap: 8 },
  promoBtn: { width: 68, height: 68, borderRadius: 12, backgroundColor: C.raised, alignItems: "center", justifyContent: "center" },
});

/**
 * Checks moves against a known solution, for solo runs (the arena checks on the server).
 * Any move that gives checkmate also counts, since some puzzles have more than one mate.
 */
export function makeLocalJudge(p: { fen: string; setup: string; solution: string[] }): (uci: string) => Promise<PuzzleVerdict> {
  let ply = 0;
  let cur = (p.setup && applyUci(p.fen, p.setup)?.fen) || p.fen;
  return async (uci: string) => {
    const expected = p.solution[ply];
    const r = applyUci(cur, uci);
    const mate = r ? new Chess(r.fen).isCheckmate() : false;
    if (!r || !expected || (uci !== expected && !mate)) {
      return { correct: false, done: true, solution: p.solution.slice(ply) };
    }
    cur = r.fen;
    ply++;
    if (mate || ply >= p.solution.length) return { correct: true, done: true };
    const reply = p.solution[ply];
    const rr = applyUci(cur, reply);
    if (!rr) return { correct: true, done: true };
    cur = rr.fen;
    ply++;
    return { correct: true, reply, done: ply >= p.solution.length };
  };
}
