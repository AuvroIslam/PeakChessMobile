// The opening trainer (the website's OpeningTrainer, phone layout). Learn walks through a line
// move by move with its notes; Practice has you play your side while the opponent answers from
// the book (or, out of book, with a popular club move from the Lichess explorer), checks every
// move against the book, and awards XP at the end of the book line.
// Not here (they need the engine or the AI coach): the "What if?" mode, the eval bar, the
// engine's judgement of moves outside the book, the top-moves panel and "Why?".
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Chess, type Square } from "chess.js";
import { getOpening, parseLine, type LineKind, type Opening, type OpeningLineSource } from "../data/openings";
import { START_FEN, sanToUci, uciToMove } from "../lib/chessUtils";
import { complete } from "../lib/progress";
import { playMoveSound, sounds } from "../lib/sound";
import { ARROW, Board, type BoardArrow } from "../components/Board";
import { Icon, type IconName } from "../components/Icon";
import { Btn, Empty, IconBtn, Press, Screen, Seg, TopBar } from "../components/ui";
import { bookMoves, fetchExplorer, movesTotal, pickWeighted } from "./learn/book";
import { Md, MoveList, Note, type NoteTone } from "./learn/parts";
import { C, PAD, R } from "../theme";
import type { StackScreen } from "../nav";

type Mode = "learn" | "practice";
type Side = "white" | "black";

const KIND_LABEL: Record<LineKind, string> = { main: "Main line", alternative: "Alternative", trap: "Trap" };

/** "Main line: Closed Ruy Lopez" — skips the prefix when the name already says it ("Trap: …"). */
function lineLabel(l: OpeningLineSource) {
  const kind = KIND_LABEL[l.kind];
  return l.name.toLowerCase().startsWith(kind.toLowerCase()) ? l.name : `${kind}: ${l.name}`;
}

interface Feedback {
  tone: "good" | "ok" | "bad" | "info" | "win";
  title: string;
  text?: string;
}

const FEEDBACK_STYLE: Record<Feedback["tone"], { tone: NoteTone; icon: IconName }> = {
  good: { tone: "good", icon: "correct" },
  ok: { tone: "info", icon: "check" },
  bad: { tone: "bad", icon: "wrong" },
  info: { tone: "info", icon: "info" },
  win: { tone: "win", icon: "trophy" },
};

const WRONG_SQUARE = "rgba(255, 90, 71, 0.55)";

const sideName = (s: Side) => (s === "white" ? "White" : "Black");

/* ------------------------------------------------------------------ the moves on the board */

interface LineMove {
  san: string;
  from: string;
  to: string;
  fen: string;
}

function movesFrom(sans: string[]): LineMove[] {
  const g = new Chess(START_FEN);
  const out: LineMove[] = [];
  for (const san of sans) {
    try {
      const m = g.move(san);
      out.push({ san: m.san, from: m.from, to: m.to, fen: g.fen() });
    } catch {
      break;
    }
  }
  return out;
}

/** A list of moves from the start position and the ply being shown (the website's useGame, trimmed). */
function useLine(initial: string[]) {
  const [state, setState] = useState(() => ({ moves: movesFrom(initial), ply: 0 }));
  const ref = useRef(state);
  const set = (next: { moves: LineMove[]; ply: number }) => {
    ref.current = next;
    setState(next);
  };
  const { moves, ply } = state;
  const fen = ply > 0 ? moves[ply - 1].fen : START_FEN;
  return {
    moves,
    ply,
    fen,
    sans: moves.map((m) => m.san),
    atEnd: ply === moves.length,
    lastMove: ply > 0 ? ([moves[ply - 1].from, moves[ply - 1].to] as [string, string]) : null,
    load(sans: string[]) {
      set({ moves: movesFrom(sans), ply: 0 });
    },
    reset() {
      set({ moves: [], ply: 0 });
    },
    setPly(p: number) {
      const cur = ref.current;
      set({ ...cur, ply: Math.max(0, Math.min(cur.moves.length, p)) });
    },
    undo(n: number) {
      const cur = ref.current;
      const p = Math.max(0, cur.ply - n);
      set({ moves: cur.moves.slice(0, p), ply: p });
    },
    /** Play a move at the current ply (dropping any moves after it). */
    apply(move: string | { from: string; to: string; promotion?: string }): LineMove | null {
      const cur = ref.current;
      const before = cur.ply > 0 ? cur.moves[cur.ply - 1].fen : START_FEN;
      const g = new Chess(before);
      try {
        const m = g.move(move);
        const lm = { san: m.san, from: m.from, to: m.to, fen: g.fen() };
        set({ moves: [...cur.moves.slice(0, cur.ply), lm], ply: cur.ply + 1 });
        return lm;
      } catch {
        return null;
      }
    },
  };
}

/* ------------------------------------------------------------------ screen */

export function OpeningScreen({ route, navigation }: StackScreen<"Opening">) {
  const opening = getOpening(route.params.id);
  if (!opening) {
    return (
      <Screen edges="both" header={<TopBar />}>
        <Empty
          icon="openings"
          text="Opening not found"
          action={<Btn title="Back to openings" icon="back" kind="primary" onPress={() => navigation.navigate("Openings")} />}
        />
      </Screen>
    );
  }
  return <Trainer key={opening.id} opening={opening} />;
}

function Trainer({ opening }: { opening: Opening }) {
  const [side, setSide] = useState<Side>(opening.side);
  const [mode, setMode] = useState<Mode>("learn");
  const [lineId, setLineId] = useState(opening.lines[0].id);
  const [pickOpen, setPickOpen] = useState(false);
  const [focusLine, setFocusLine] = useState<string | null>(null);
  /** Learn: show the next line move as an arrow. */
  const [learnArrow, setLearnArrow] = useState(true);
  /** Practice: hint revealed (book arrow). */
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  /** Practice: the square of a move that isn't in the book, shown red until the next move. */
  const [wrongSq, setWrongSq] = useState<string | null>(null);
  const [stats, setStatsState] = useState({ book: 0, mistakes: 0 });
  const statsRef = useRef(stats);
  const setStats = (next: { book: number; mistakes: number }) => {
    statsRef.current = next;
    setStatsState(next);
  };
  const [lineDone, setLineDone] = useState(false);
  const lineDoneRef = useRef(false);
  const [oppThinking, setOppThinking] = useState(false);
  /** Practice: the opponent found no book or club move to play. */
  const [outOfBook, setOutOfBook] = useState(false);
  /** Bumped on every (re)start of Practice so the opponent effect re-runs even when the position didn't change. */
  const [practiceRun, setPracticeRun] = useState(0);
  const [oppNote, setOppNote] = useState<{ san: string; note: string } | null>(null);

  const game = useLine(parseLine(opening.lines[0].pgn).map((m) => m.san));
  const userColor = side === "white" ? "w" : "b";
  const turn = game.fen.split(" ")[1];
  const book = useMemo(() => bookMoves(game.fen, opening.id), [game.fen, opening.id]);
  const gameOver = useMemo(() => new Chess(game.fen).isGameOver(), [game.fen]);

  const line = opening.lines.find((l) => l.id === lineId)!;
  const parsedLine = useMemo(() => parseLine(line.pgn), [line]);
  // reqId = "epoch": bumped on restart/take-back so stale async results are ignored.
  const reqId = useRef(0);
  const oppReq = useRef(0);

  function markDone(done: boolean) {
    lineDoneRef.current = done;
    setLineDone(done);
  }

  // ---------------------------------------------------------------- modes
  function startLearn(lid: string) {
    const l = opening.lines.find((x) => x.id === lid)!;
    reqId.current++;
    oppReq.current++;
    setOppThinking(false);
    setOppNote(null);
    setOutOfBook(false);
    setWrongSq(null);
    setLineId(lid);
    setPickOpen(false);
    setMode("learn");
    setFeedback(null);
    game.load(parseLine(l.pgn).map((m) => m.san));
  }

  function startPractice(lid: string | null) {
    reqId.current++;
    oppReq.current++;
    setOppNote(null);
    setOppThinking(false);
    setOutOfBook(false);
    setWrongSq(null);
    setFocusLine(lid);
    setMode("practice");
    setShowHint(false);
    markDone(false);
    setStats({ book: 0, mistakes: 0 });
    // Restarting at the start position leaves the position unchanged; this makes the opponent effect run again.
    setPracticeRun((n) => n + 1);
    setFeedback({
      tone: "info",
      title: lid ? `Practising: ${opening.lines.find((l) => l.id === lid)?.name}` : `Practising the ${opening.name}`,
      text: `You play ${sideName(side)}. Your opponent replies like a club player${lid ? " following this line" : ", sometimes with the main line and sometimes with sidelines or mistakes"}.`,
    });
    game.reset();
  }

  function changeMode(m: Mode) {
    if (m === mode) return;
    if (m === "learn") startLearn(lineId);
    else startPractice(null);
  }

  // ---------------------------------------------------------------- opponent (practice)
  useEffect(() => {
    if (mode !== "practice" || !game.atEnd || turn === userColor || gameOver) {
      setOppThinking(false);
      return;
    }
    const my = ++oppReq.current;
    const epoch = reqId.current;
    const fen = game.fen;
    const sans = game.sans;
    setOppThinking(true);
    setOutOfBook(false);
    const timer = setTimeout(async () => {
      let chosen: { san?: string; uci?: string; note?: string; bad?: boolean; fromBook?: boolean } | null = null;
      // 1) Follow the focused line while we're still on it
      if (focusLine) {
        const fl = parseLine(opening.lines.find((l) => l.id === focusLine)!.pgn);
        const onLine = sans.every((s, i) => fl[i]?.san === s);
        const next = fl[sans.length];
        if (onLine && next) chosen = { san: next.san, note: next.note, bad: next.bad, fromBook: true };
      }
      // 2) Otherwise pick from the opening's book (mistakes are rarer)
      if (!chosen) {
        const pick = pickWeighted(bookMoves(fen, opening.id).map((b) => ({ ...b, weight: b.bad ? b.weight * 0.6 : b.weight })));
        if (pick) chosen = { san: pick.san, note: pick.note, bad: pick.bad, fromBook: true };
      }
      // 3) Out of book: what club players play on Lichess
      if (!chosen) {
        const ex = await fetchExplorer(fen);
        if (ex.available && ex.moves?.length) {
          const total = ex.total || 1;
          const pool = ex.moves.filter((m) => movesTotal(m) / total >= 0.04).map((m) => ({ ...m, weight: movesTotal(m) }));
          const pick = pickWeighted(pool);
          if (pick) chosen = { uci: pick.uci, note: `A popular club move here (${Math.round((movesTotal(pick) / total) * 100)}% of games).` };
        }
      }
      if (my !== oppReq.current || epoch !== reqId.current) return;
      setOppThinking(false);
      if (!chosen) {
        setOutOfBook(true);
        return;
      }
      const played = chosen.san ? game.apply(chosen.san) : game.apply(uciToMove(chosen.uci!));
      if (!played) return;
      playMoveSound(played.san);
      setWrongSq(null);
      if (chosen.bad) {
        setFeedback({ tone: "win", title: `Your opponent played ${played.san}?`, text: `${chosen.note ?? "That's a known mistake."} Can you punish it?` });
      } else if (chosen.note) {
        setOppNote({ san: played.san, note: chosen.note });
      }
      // The book can also run out on the opponent's move: that ends the line too.
      const s = statsRef.current;
      if (chosen.fromBook && !lineDoneRef.current && s.book > 0 && !bookMoves(played.fen, opening.id).length && !new Chess(played.fen).isGameOver()) {
        const clean = s.mistakes === 0;
        const xp = complete(`opening:${opening.id}`, clean ? 40 : 20);
        sounds.success();
        markDone(true);
        setFeedback({
          tone: "win",
          title: `End of the book line! +${xp} XP`,
          text: `You played ${s.book} book moves${clean ? " without a single mistake" : ""}. Keep playing to practise the middlegame, or restart to see a different line.`,
        });
      }
    }, 550);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, game.fen, game.atEnd, turn, userColor, gameOver, practiceRun]);

  // Switching sides restarts practice (the opponent moves first if you play Black)
  const firstSide = useRef(true);
  useEffect(() => {
    if (firstSide.current) {
      firstSide.current = false;
      return;
    }
    if (mode === "practice") startPractice(focusLine);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side]);

  // ---------------------------------------------------------------- user moves
  function judgeMove(fenBefore: string, san: string, fenAfter: string, to: string) {
    const before = bookMoves(fenBefore, opening.id);
    const entry = before.find((b) => b.san === san);
    const s = statsRef.current;
    if (entry && !entry.bad) {
      const newBook = s.book + 1;
      setStats({ ...s, book: newBook });
      if (!bookMoves(fenAfter, opening.id).length) {
        const clean = s.mistakes === 0;
        const xp = complete(`opening:${opening.id}`, clean ? 40 : 20);
        sounds.success();
        markDone(true);
        setFeedback({
          tone: "win",
          title: `End of the book line! +${xp} XP`,
          text: `${entry.note ? entry.note + "\n\n" : ""}You played ${newBook} book moves${clean ? " without a single mistake" : ""}. Keep playing to practise the middlegame, or restart to see a different line.`,
        });
      } else {
        setFeedback({ tone: "good", title: entry.kind === "main" ? `${san} is the main line` : `${san} is a book move`, text: entry.note });
      }
      return;
    }
    if (entry?.bad) {
      setStats({ ...s, mistakes: s.mistakes + 1 });
      sounds.wrong();
      setWrongSq(to);
      setFeedback({ tone: "bad", title: `${san}? You walked into a trap!`, text: entry.note });
      return;
    }
    // Out of book already: there is nothing to check the move against.
    if (!before.length) {
      setFeedback(null);
      return;
    }
    // Not in our book: the website asks the engine; here the book move is the answer.
    const main = before.find((b) => !b.bad);
    setStats({ ...s, mistakes: s.mistakes + 1 });
    sounds.wrong();
    setWrongSq(to);
    setFeedback({
      tone: "bad",
      title: `${san} isn't the book move`,
      text: `It isn't in our repertoire.${main ? ` The book move is **${main.san}**.` : ""} Take it back and try again.`,
    });
  }

  function onMove(from: Square, to: Square): boolean {
    const fenBefore = game.fen;
    const g = new Chess(fenBefore);
    const cands = g.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (!cands.length) return false;
    const promotion = cands.some((m) => m.promotion) ? "q" : undefined;
    if (mode === "learn") {
      // Playing the next line move advances; anything else is pointed back to the line.
      const san = g.move({ from, to, promotion }).san;
      const next = game.moves[game.ply];
      if (next && next.san === san) {
        game.setPly(game.ply + 1);
        playMoveSound(san);
        setFeedback(null);
        return true;
      }
      sounds.wrong();
      setFeedback({
        tone: "info",
        title: `${san} leaves the line`,
        text: next ? `This line goes on with **${next.san}**. Play it on the board, or tap Next move.` : "That's the end of the line. Practise it to play on.",
      });
      return false;
    }
    const played = game.apply({ from, to, promotion });
    if (!played) return false;
    playMoveSound(played.san);
    setOppNote(null);
    setShowHint(false);
    setWrongSq(null);
    judgeMove(fenBefore, played.san, played.fen, to);
    return true;
  }

  function takeBack() {
    reqId.current++;
    oppReq.current++;
    setOppNote(null);
    setOppThinking(false);
    setOutOfBook(false);
    setWrongSq(null);
    markDone(false);
    // undo opponent's reply too, so it's the user's turn again
    const n = turn === userColor ? 2 : 1;
    game.undo(Math.min(n, game.ply));
    setFeedback({ tone: "info", title: "Move taken back", text: "It's your move again. Try a different one." });
  }

  function goTo(p: number) {
    setFeedback(null);
    game.setPly(p);
  }

  // ---------------------------------------------------------------- board
  const bookMain = book.find((b) => !b.bad);
  const arrows: BoardArrow[] = [];
  if (mode === "learn" && learnArrow) {
    const next = game.moves[game.ply];
    if (next) arrows.push({ from: next.from, to: next.to, color: ARROW.best });
  }
  if (mode === "practice" && showHint && turn === userColor && bookMain) {
    const uci = sanToUci(game.fen, bookMain.san);
    if (uci) arrows.push({ from: uci.slice(0, 2), to: uci.slice(2, 4), color: ARROW.idea });
  }
  const highlights = mode === "practice" && wrongSq && feedback?.tone === "bad" ? { [wrongSq]: WRONG_SQUARE } : undefined;
  const movable = mode === "practice" ? (game.atEnd && turn === userColor && !oppThinking ? side : "none") : "both";

  // fit the board: the screen's width, or the height left after the bars, buttons and some panel
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const CHROME = 52 + 46 + 44 + 46 + 4 * 10 + 16; // top bar, switch, controls, footer, gaps, bottom padding
  const MIN_PANEL = 140;
  const boardSize = Math.floor(Math.max(220, Math.min(width - PAD * 2, height - insets.top - insets.bottom - CHROME - MIN_PANEL)));

  const other: Side = side === "white" ? "black" : "white";
  const fb = feedback ? FEEDBACK_STYLE[feedback.tone] : null;
  const feedbackNote = feedback && fb && (
    <Note tone={fb.tone} icon={fb.icon} title={feedback.title}>
      {feedback.text ? <Md text={feedback.text} /> : null}
    </Note>
  );

  // ---------------------------------------------------------------- controls, panel, footer
  let controls;
  let body;
  let foot;
  if (mode === "learn") {
    const atEndOfLine = game.ply > 0 && game.ply === game.moves.length;
    const currentNote = game.ply > 0 ? parsedLine[game.ply - 1] : null;
    controls = (
      <>
        <IconBtn name="first" label="First move" onPress={() => goTo(0)} color={game.ply === 0 ? C.disabledText : C.chalk} />
        <IconBtn name="prev" label="Previous move" onPress={() => goTo(game.ply - 1)} color={game.ply === 0 ? C.disabledText : C.chalk} />
        <IconBtn name="next" label="Next move" onPress={() => goTo(game.ply + 1)} color={game.atEnd ? C.disabledText : C.chalk} />
        <IconBtn name="last" label="Last move" onPress={() => goTo(game.moves.length)} color={game.atEnd ? C.disabledText : C.chalk} />
        <View style={{ flex: 1 }} />
        <IconBtn
          name={learnArrow ? "show" : "hide"}
          label={learnArrow ? "Hide the next-move arrow" : "Show the next move as an arrow"}
          onPress={() => setLearnArrow((v) => !v)}
          color={learnArrow ? C.chalk : C.pencil}
        />
      </>
    );
    body = (
      <>
        {feedbackNote}

        <View style={{ gap: 6 }}>
          <Text style={st.label}>Line</Text>
          <Press onPress={() => setPickOpen((o) => !o)} label="Pick a line" scale={0.98} style={st.select}>
            <Text style={st.selectText} numberOfLines={1}>
              {lineLabel(line)}
            </Text>
            <View style={pickOpen ? { transform: [{ rotate: "180deg" }] } : undefined}>
              <Icon name="expand" size={18} color={C.pencil} />
            </View>
          </Press>
          {pickOpen && (
            <View style={st.options}>
              {opening.lines.map((l) => (
                <Pressable key={l.id} onPress={() => startLearn(l.id)} style={[st.option, l.id === lineId && st.optionOn]} accessibilityRole="button">
                  <Text style={[st.optionText, l.id === lineId && { color: C.chalk }]}>{lineLabel(l)}</Text>
                  {l.id === lineId && <Icon name="check" size={16} color={C.green} />}
                </Pressable>
              ))}
            </View>
          )}
          <Text style={st.small}>{line.summary}</Text>
        </View>

        {game.ply === 0 ? (
          <Note tone="neutral" icon="openings" title={`About the ${opening.name}`}>
            <Md text={opening.description} />
            {opening.ideas.map((i) => (
              <View key={i} style={st.idea}>
                <View style={st.bullet} />
                <Text style={st.ideaText}>{i}</Text>
              </View>
            ))}
          </Note>
        ) : (
          <Note
            tone={currentNote?.bad ? "bad" : currentNote?.good ? "good" : "info"}
            icon={currentNote?.bad ? "warning" : currentNote?.good ? "star" : "openings"}
            title={
              <>
                {Math.ceil(game.ply / 2)}
                {game.ply % 2 === 1 ? ". " : "... "}
                {game.moves[game.ply - 1].san}
                {currentNote?.bad ? <Text style={st.tagBad}> Mistake </Text> : null}
              </>
            }
          >
            {currentNote?.note ? <Md text={currentNote.note} /> : <Text style={st.small}>A natural move. Keep going.</Text>}
          </Note>
        )}

        {atEndOfLine && (
          <Note tone="win" icon="endgames" title="End of the line">
            <Text style={st.noteText}>Now practise it: you play {sideName(side)} and we check every move.</Text>
          </Note>
        )}

        <MoveList sans={game.sans} current={game.ply} onSelect={goTo} />
      </>
    );
    // One clear next step: walk through the line, and once it is done, practise it.
    foot = atEndOfLine ? (
      <Btn title="Practise this line" icon="target" kind="primary" flex onPress={() => startPractice(lineId)} />
    ) : (
      <>
        <Btn
          title={game.ply === 0 ? `Show 1.${game.moves[0]?.san ?? ""}` : "Next move"}
          icon="forward"
          kind="primary"
          flex
          disabled={game.ply >= game.moves.length}
          onPress={() => goTo(game.ply + 1)}
        />
        <Btn title="Practise" icon="target" onPress={() => startPractice(lineId)} />
      </>
    );
  } else {
    const yourTurn = turn === userColor && !oppThinking;
    const focusName = focusLine ? opening.lines.find((l) => l.id === focusLine)?.name : null;
    const finished = lineDone || gameOver;
    controls = (
      <View style={st.stats}>
        <View style={st.stat}>
          <Icon name="openings" size={14} color={C.pencil} />
          <Text style={st.statText}>Book moves: {stats.book}</Text>
        </View>
        <View style={st.stat}>
          <Icon name="wrong" size={14} color={C.pencil} />
          <Text style={st.statText}>Mistakes: {stats.mistakes}</Text>
        </View>
        {focusName ? (
          <View style={[st.stat, { flexShrink: 1 }]}>
            <Icon name="target" size={14} color={C.pencil} />
            <Text style={st.statText} numberOfLines={1}>
              {focusName}
            </Text>
          </View>
        ) : null}
      </View>
    );
    body = (
      <>
        {gameOver ? (
          <Note tone="neutral" icon="endgames" title="Game over">
            <Text style={st.noteText}>Press Restart to play again.</Text>
          </Note>
        ) : (
          <Note tone={yourTurn ? "good" : "neutral"} icon={yourTurn ? "hand" : "bot"} title={yourTurn ? "Your move" : "Opponent is thinking…"}>
            {yourTurn ? (
              <Text style={st.noteText}>{lineDone ? "The book line is done, so play on or restart." : `Find the book move for ${sideName(side)}.`}</Text>
            ) : null}
          </Note>
        )}

        {feedbackNote}

        {oppNote && (
          <Note tone="neutral" icon="people" title={`Opponent played ${oppNote.san}`}>
            <Md text={oppNote.note} />
          </Note>
        )}

        {outOfBook && !gameOver && (
          <Note tone="neutral" icon="bot" title="Your opponent is out of book">
            <Text style={st.noteText}>There's no book move to answer with here. Take back or restart to practise again.</Text>
          </Note>
        )}

        {showHint && yourTurn && !gameOver && (
          <Note tone="info" icon="hint" title="Hint">
            <Text style={st.noteText}>{bookMain ? "The orange arrow shows the book move." : "You're out of book, so there's no book move to show."}</Text>
          </Note>
        )}

        <MoveList sans={game.sans} current={game.ply} emptyText={side === "black" ? "Your opponent moves first." : "Make your first move."} />
      </>
    );
    foot = (
      <>
        <Btn title="Hint" icon={showHint ? "hide" : "hint"} flex disabled={!yourTurn || gameOver} onPress={() => setShowHint((h) => !h)} />
        <Btn title="Take back" icon="takeback" flex disabled={game.ply === 0} onPress={takeBack} />
        <Btn title="Restart" icon="restart" flex kind={finished ? "primary" : "raised"} onPress={() => startPractice(focusLine)} />
      </>
    );
  }

  return (
    <Screen edges="both" scroll={false} header={<TopBar title={opening.name} />}>
      <View style={st.modeRow}>
        <Seg
          tone="dark"
          style={{ flex: 1 }}
          options={[
            { key: "learn", label: "Learn", icon: "openings" },
            { key: "practice", label: "Practice", icon: "target" },
          ]}
          value={mode}
          onChange={changeMode}
        />
        <Press onPress={() => setSide(other)} label={`You play ${sideName(side)}. Switch to ${sideName(other)}`} scale={0.94}>
          <View style={st.sideSwitch}>
            <View style={[st.sideDot, side === "white" ? st.dotWhite : st.dotBlack]} />
            <Text style={st.sideText}>{sideName(side)}</Text>
            <Icon name="flip" size={15} color={C.pencil} />
          </View>
        </Press>
      </View>

      <View style={{ alignItems: "center", marginTop: 10 }}>
        <Board
          fen={game.fen}
          size={boardSize}
          orientation={side}
          onMove={onMove}
          movable={movable}
          lastMove={game.lastMove}
          highlights={highlights}
          arrows={arrows}
        />
      </View>

      <View style={[st.controls, { width: boardSize, alignSelf: "center" }]}>{controls}</View>

      <ScrollView style={st.panel} contentContainerStyle={{ gap: 10, paddingBottom: 10 }} showsVerticalScrollIndicator={false}>
        {body}
      </ScrollView>

      <View style={st.foot}>{foot}</View>
    </Screen>
  );
}

const st = StyleSheet.create({
  modeRow: { flexDirection: "row", alignItems: "center", gap: 10, height: 46 },
  sideSwitch: { flexDirection: "row", alignItems: "center", gap: 7, height: 46, paddingHorizontal: 12, borderRadius: R.ctl, backgroundColor: C.raised },
  sideDot: { width: 12, height: 12, borderRadius: 6 },
  dotWhite: { backgroundColor: "#eee" },
  dotBlack: { backgroundColor: "#111", borderWidth: 2, borderColor: "#666" },
  sideText: { color: C.chalk, fontWeight: "700", fontSize: 14 },
  controls: { flexDirection: "row", alignItems: "center", height: 44, marginTop: 4 },
  stats: { flex: 1, flexDirection: "row", alignItems: "center", gap: 14 },
  stat: { flexDirection: "row", alignItems: "center", gap: 4 },
  statText: { color: C.pencil, fontSize: 13 },
  panel: { flex: 1, marginTop: 6 },
  foot: { flexDirection: "row", gap: 8, marginTop: 10 },
  label: { color: C.pencil, fontSize: 12.5, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase" },
  select: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 12, borderRadius: R.ctl, backgroundColor: C.inset, borderWidth: 1, borderColor: C.rule },
  selectText: { flex: 1, color: C.chalk, fontWeight: "700", fontSize: 14.5 },
  options: { borderRadius: R.ctl, backgroundColor: C.inset, borderWidth: 1, borderColor: C.rule, overflow: "hidden" },
  option: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 12, paddingVertical: 8 },
  optionOn: { backgroundColor: C.hover },
  optionText: { flex: 1, color: C.chalk2, fontSize: 14.5, fontWeight: "600" },
  small: { color: C.pencil, fontSize: 13.5, lineHeight: 19 },
  noteText: { color: C.chalk2, fontSize: 14.5, lineHeight: 21 },
  idea: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingLeft: 2 },
  bullet: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.pencil, marginTop: 8 },
  ideaText: { flex: 1, color: C.chalk2, fontSize: 14, lineHeight: 20 },
  tagBad: { backgroundColor: C.red, color: "#fff", fontSize: 12, fontWeight: "700" },
});
