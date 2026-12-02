// Game review (website: pages/ReviewPage.tsx). Stockfish (lib/engine.ts, in a hidden WebView) goes
// through every move and grades it from best to blunder. Then:
//   - step through the game; each move says what it was and what was best instead
//   - "Retry this move" after a mistake: find a better one, the engine checks it
//   - what if: play your own moves from any position, with the engine's verdict
//   - "Show best move" (a setting): the engine's best move in every position
import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Chess, type Square } from "chess.js";
import { ARROW, Board, type BoardArrow } from "../components/Board";
import { Icon } from "../components/Icon";
import { Btn, IconBtn, Screen, TopBar } from "../components/ui";
import { Toggle } from "./account/common";
import { MoveList, Note } from "./learn/parts";
import { C, PAD, R } from "../theme";
import { CancelledError, EngineError, useAnalysis, useEngine } from "../lib/engine";
import { CLASS_META, formatScore, IS_ERROR, reviewGame, ReviewError, scoreToCp, winLoss, type MoveClass, type Review } from "../lib/review";
import { formatLine, uciLineToSan } from "../lib/chessUtils";
import { updateSettings, useSettings } from "../lib/settings";
import { playMoveSound, sounds } from "../lib/sound";
import type { StackScreen } from "../nav";

const DEPTH = 14;

export function ReviewScreen({ route }: StackScreen<"Review">) {
  const { pgn, side, label = "your game" } = route.params;
  const engine = useEngine();
  const [review, setReview] = useState<Review | null>(null);
  const [progress, setProgress] = useState<{ p: number; note: string }>({ p: 0, note: "Starting the engine…" });
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError("");
    setProgress({ p: 0, note: "Starting the engine…" });
    reviewGame(engine, pgn, { depth: DEPTH, side, onProgress: (p, note) => !cancelled && setProgress({ p, note }), cancelled: () => cancelled })
      .then((r) => {
        if (cancelled) return;
        setReview(r);
        sounds.success();
      })
      .catch((e) => {
        if (cancelled || e instanceof CancelledError) return;
        setError(e instanceof ReviewError || e instanceof EngineError ? e.message : `The review stopped (${String(e)}).`);
      });
    return () => {
      cancelled = true;
      engine.cancelAll();
    };
  }, [engine, pgn, side, attempt]);

  if (review) return <ReviewView review={review} />;

  const pct = Math.round(progress.p * 100);
  return (
    <Screen edges="both" header={<TopBar title="Game review" />}>
      <View style={st.busyCard}>
        <Icon name="review" size={30} color={C.brandMuted} />
        <Text style={st.busyTitle}>{error ? "Couldn't review this game" : `Reviewing ${label}`}</Text>
        {error ? (
          <>
            <Text style={st.busyText}>{error}</Text>
            <Btn
              title="Try again"
              icon="restart"
              kind="primary"
              onPress={() => {
                engine.retry();
                setAttempt((a) => a + 1);
              }}
            />
          </>
        ) : (
          <>
            <View style={st.bar}>
              <View style={[st.barFill, { width: `${pct}%` }]} />
            </View>
            <Text style={st.busyText}>{progress.note}</Text>
            <Text style={st.busyHint}>Stockfish runs on your phone, so this takes a moment. Longer games take longer.</Text>
          </>
        )}
      </View>
    </Screen>
  );
}

type WhatIf = { moves: { san: string; from: string; to: string; fen: string }[] };
type Retry = { fen: string; result?: string; ok?: boolean; from?: string; to?: string };

function ReviewView({ review }: { review: Review }) {
  const [ply, setPlyRaw] = useState(0);
  const [orientation, setOrientation] = useState<"white" | "black">(review.mySide === "b" ? "black" : "white");
  const [retry, setRetryRaw] = useState<Retry | null>(null);
  const [whatIf, setWhatIf] = useState<WhatIf | null>(null);
  const { showBest } = useSettings();
  const engine = useEngine();
  const retryId = useRef(0);
  const max = review.moves.length;

  const setRetry = (r: Retry | null) => {
    retryId.current++;
    setRetryRaw(r);
    if (r) setWhatIf(null);
  };
  const setPly = (n: number) => {
    setRetry(null);
    setWhatIf(null);
    setPlyRaw(Math.max(0, Math.min(max, n)));
  };

  const move = ply > 0 ? review.moves[ply - 1] : null;
  const meta = move ? CLASS_META[move.cls] : null;
  const gameFen = ply === 0 ? review.startFen : review.moves[ply - 1].fenAfter;
  const whatIfFen = whatIf ? (whatIf.moves[whatIf.moves.length - 1]?.fen ?? gameFen) : null;
  const fen = retry ? retry.fen : (whatIfFen ?? gameFen);

  const { analysis: wiRaw, thinking: wiThinking } = useAnalysis(engine, whatIfFen ?? gameFen, { enabled: Boolean(whatIf), multipv: 1, depth: 16 });
  const wi = whatIf && wiRaw && wiRaw.fen === whatIfFen ? wiRaw : null;
  const wiBestUci = wi?.lines[0]?.moves[0] ?? wi?.bestMove ?? null;
  const wiBestSan = wiBestUci && whatIfFen ? uciLineToSan(whatIfFen, [wiBestUci])[0] : undefined;
  const nextBest = !whatIf && !retry && ply < max ? review.moves[ply] : null;
  const score = retry ? null : whatIf ? (wi?.lines[0]?.score ?? null) : review.scores[ply];

  const arrows: BoardArrow[] = [];
  const arrow = (u: string | null | undefined) => {
    if (u) arrows.push({ from: u.slice(0, 2), to: u.slice(2, 4), color: ARROW.best });
  };
  if (whatIf) {
    if (showBest) arrow(wiBestUci);
  } else if (!retry) {
    if (showBest) arrow(nextBest?.bestUci);
    else if (move && move.cls !== "best" && move.cls !== "book") arrow(move.bestUci);
  }

  const counts = useMemo(() => {
    const c: Record<"w" | "b", Partial<Record<MoveClass, number>>> = { w: {}, b: {} };
    for (const m of review.moves) c[m.color][m.cls] = (c[m.color][m.cls] ?? 0) + 1;
    return c;
  }, [review]);
  const nextMistakeIdx = review.moves.findIndex((m, i) => i >= ply && IS_ERROR(m.cls));
  const mistakeCount = review.moves.filter((m) => IS_ERROR(m.cls)).length;
  const name = (c: "w" | "b") => (c === "w" ? review.headers.White : review.headers.Black) || (c === "w" ? "White" : "Black");
  const moveNo = move ? `${Math.ceil(ply / 2)}${move.color === "w" ? "." : "..."}` : "";
  const retryWaiting = retry && retry.ok === undefined && !retry.from;

  /** A retry move: the engine says whether it keeps the position. */
  function onRetryMove(from: Square, to: Square) {
    if (!retry || !move || retry.from) return false;
    const g = new Chess(retry.fen);
    let san: string;
    try {
      san = g.move({ from, to, promotion: "q" }).san;
    } catch {
      return false;
    }
    playMoveSound(san);
    const placed = { fen: g.fen(), from, to };
    setRetryRaw({ ...placed, result: "Checking your move…" });
    const id = retryId.current;
    engine
      .analyze(placed.fen, { depth: 13 })
      .then((a) => {
        if (id !== retryId.current) return;
        const after = a.lines[0]?.score ?? { type: "cp" as const, value: 0 };
        const sgn = move.color === "w" ? 1 : -1;
        const ok = winLoss(review.scores[ply - 1], after, move.color) < 6 || scoreToCp(after) * sgn >= scoreToCp(review.scores[ply - 1]) * sgn - 40;
        if (ok) sounds.success();
        else sounds.wrong();
        setRetryRaw({
          ...placed,
          ok,
          result: ok
            ? `${san} keeps the position at ${formatScore(after)}, instead of ${formatScore(move.scoreAfter)} after ${move.san}. Well found.`
            : `${san} gives ${formatScore(after)}, which is still not the best. The engine wanted ${move.bestLine[0] ?? "?"}.`,
        });
      })
      .catch(() => {
        if (id === retryId.current) setRetryRaw({ ...placed, ok: false, result: "Couldn't check that move right now. Try again." });
      });
    return true;
  }

  /** Outside a retry, a move on the board starts or extends a what-if line. */
  function onWhatIfMove(from: Square, to: Square) {
    const g = new Chess(fen);
    let san: string;
    try {
      san = g.move({ from, to, promotion: "q" }).san;
    } catch {
      return false;
    }
    playMoveSound(san);
    const entry = { san, from, to, fen: g.fen() };
    setWhatIf((w) => ({ moves: [...(w?.moves ?? []), entry] }));
    return true;
  }

  const whatIfText = useMemo(() => {
    if (!whatIf) return "";
    const first = new Chess(gameFen);
    let n = Number(first.fen().split(" ")[5]);
    let white = first.turn() === "w";
    return whatIf.moves
      .map((m, i) => {
        const t = white ? `${n}. ${m.san}` : i === 0 ? `${n}... ${m.san}` : m.san;
        if (!white) n++;
        white = !white;
        return t;
      })
      .join(" ");
  }, [whatIf, gameFen]);

  // the board fits the width, or the height left over for a usable panel
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const CHROME = 52 + 44 + 46 + 3 * 10 + 16;
  const boardSize = Math.floor(Math.max(220, Math.min(width - PAD * 2, height - insets.top - insets.bottom - CHROME - 170)));

  const lastMove: [string, string] | null = retry
    ? retry.from
      ? [retry.from, retry.to!]
      : null
    : whatIf
      ? [whatIf.moves[whatIf.moves.length - 1].from, whatIf.moves[whatIf.moves.length - 1].to]
      : move
        ? [move.from, move.to]
        : null;
  const highlights = move && !retry && !whatIf && meta && move.cls !== "book" ? { [move.to]: meta.color } : undefined;
  const turn = new Chess(fen).turn() === "w" ? "white" : "black";

  const bestDetail = whatIf ? (wiBestSan ? `Best here: ${wiBestSan}` : wiThinking ? "Thinking…" : "") : nextBest?.bestLine[0] ? `Best here: ${nextBest.bestLine[0]}` : "";

  return (
    <Screen
      edges="both"
      scroll={false}
      header={
        <TopBar
          title={`${name("w")} vs ${name("b")}`}
          right={<IconBtn name="flip" label="Flip board" onPress={() => setOrientation((o) => (o === "white" ? "black" : "white"))} />}
        />
      }
    >
      <View style={{ alignItems: "center" }}>
        <Board
          fen={fen}
          size={boardSize}
          orientation={orientation}
          lastMove={lastMove}
          arrows={arrows}
          highlights={highlights}
          movable={retryWaiting ? (move?.color === "w" ? "white" : "black") : retry ? "none" : turn}
          onMove={retry ? onRetryMove : onWhatIfMove}
        />
      </View>

      <View style={[st.controls, { width: boardSize, alignSelf: "center" }]}>
        <IconBtn name="first" label="Start" onPress={() => setPly(0)} />
        <IconBtn name="prev" label="Previous move" onPress={() => setPly(ply - 1)} />
        <IconBtn name="next" label="Next move" onPress={() => setPly(ply + 1)} />
        <IconBtn name="last" label="Last move" onPress={() => setPly(max)} />
        <View style={{ flex: 1 }} />
        <Text style={st.eval}>{score ? formatScore(score) : wiThinking ? "…" : ""}</Text>
      </View>

      <ScrollView style={st.panel} contentContainerStyle={{ gap: 10, paddingBottom: 10 }} showsVerticalScrollIndicator={false}>
        <View style={st.bestRow}>
          <Icon name="hint" size={18} color={showBest ? C.green : C.pencil} />
          <View style={{ flex: 1 }}>
            <Text style={st.bestTitle}>Show best move</Text>
            {showBest && bestDetail ? <Text style={st.bestDetail}>{bestDetail}</Text> : null}
          </View>
          <Toggle value={showBest} onChange={(v) => updateSettings({ showBest: v })} label="Show best move" />
        </View>

        {whatIf && (
          <Note tone="info" icon="review" title="What if…">
            <Text style={st.text}>
              <Text style={{ fontWeight: "700", color: C.chalk }}>{whatIfText}</Text>
              <Text style={{ color: C.pencil }}>{wi ? `  ${formatScore(wi.lines[0]?.score)}` : wiThinking ? "  thinking…" : ""}</Text>
            </Text>
            <Text style={st.small}>Your own line from this position. Keep playing moves for either side; the game itself is unchanged.</Text>
            <View style={st.row}>
              <Btn title="Undo" icon="takeback" small onPress={() => setWhatIf((w) => (w && w.moves.length > 1 ? { moves: w.moves.slice(0, -1) } : null))} />
              <Btn title="Back to the game" icon="back" small onPress={() => setWhatIf(null)} />
            </View>
          </Note>
        )}

        {move && meta ? (
          <View style={[st.moveCard, { borderLeftColor: meta.color }]}>
            <View style={st.moveHead}>
              <View style={[st.badge, { backgroundColor: meta.color }]}>
                <Text style={st.badgeText}>{meta.symbol}</Text>
              </View>
              <Text style={st.moveTitle}>
                {moveNo} {move.san} {move.cls === "book" ? "is a book move" : `is ${move.cls === "inaccuracy" || move.cls === "excellent" ? "an" : "a"} `}
                {move.cls !== "book" ? <Text style={{ color: meta.color }}>{meta.label.toLowerCase()}</Text> : null}
              </Text>
              <Text style={st.score}>{formatScore(move.scoreAfter)}</Text>
            </View>
            {move.cls !== "best" && move.cls !== "book" && move.bestLine.length > 0 && (
              <Text style={st.small}>
                Best was <Text style={{ fontWeight: "700", color: C.chalk }}>{move.bestLine[0]}</Text>  {formatLine(move.fenBefore, move.bestLine)}
              </Text>
            )}
            {IS_ERROR(move.cls) && !retry && <Btn title="Retry this move" icon="restart" small onPress={() => setRetry({ fen: move.fenBefore })} style={{ alignSelf: "flex-start" }} />}
          </View>
        ) : (
          !whatIf && (
            <Note tone="info" icon="review" title={`${name("w")} vs ${name("b")}`}>
              <Text style={st.small}>
                {mistakeCount
                  ? `Found ${mistakeCount} ${mistakeCount === 1 ? "mistake" : "mistakes"}. Press "Next mistake" to jump to the first one, or step through with the arrows.`
                  : "No real mistakes found. Step through the game with the arrows."}{" "}
                Play your own moves on the board any time to see what would have happened.
              </Text>
            </Note>
          )
        )}

        {retryWaiting && (
          <Note tone="info" icon="hand" title={`Find a better move for ${move?.color === "w" ? "White" : "Black"}`}>
            <Text style={st.small}>Make your move on the board.</Text>
          </Note>
        )}
        {retry?.result && (
          <Note tone={retry.ok ? "good" : retry.ok === false ? "bad" : "neutral"} icon={retry.ok ? "correct" : retry.ok === false ? "wrong" : "engine"} title={retry.ok ? "Well found" : retry.ok === false ? "Not quite" : "Checking…"}>
            <Text style={st.text}>{retry.result}</Text>
            <View style={st.row}>
              {retry.ok === false && <Btn title="Try again" icon="restart" small onPress={() => setRetry({ fen: move!.fenBefore })} />}
              <Btn title="Show game move" icon="back" small onPress={() => setRetry(null)} />
            </View>
          </Note>
        )}

        <MoveList sans={review.moves.map((m) => m.san)} current={ply} onSelect={setPly} />

        <View style={st.accRow}>
          {(["w", "b"] as const).map((c) => (
            <View key={c} style={st.acc}>
              <View style={[st.sideDot, c === "w" ? st.dotW : st.dotB]} />
              <View style={{ flex: 1 }}>
                <Text style={st.accName} numberOfLines={1}>
                  {name(c)}
                </Text>
                <Text style={st.small}>
                  Accuracy <Text style={{ color: C.chalk, fontWeight: "800" }}>{review.accuracy[c].toFixed(1)}</Text>
                </Text>
                <View style={st.counts}>
                  {(["inaccuracy", "mistake", "blunder"] as const).map((k) => (
                    <View key={k} style={st.count}>
                      <Text style={[st.countSym, { color: CLASS_META[k].color }]}>{CLASS_META[k].symbol}</Text>
                      <Text style={st.countNum}>{counts[c][k] ?? 0}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>
          ))}
        </View>

      </ScrollView>

      <View style={st.foot}>
        <Btn title="Next mistake" icon="target" kind="primary" flex disabled={nextMistakeIdx < 0} onPress={() => setPly(nextMistakeIdx + 1)} />
      </View>
    </Screen>
  );
}

const st = StyleSheet.create({
  busyCard: { alignItems: "center", gap: 12, padding: 22, borderRadius: 18, backgroundColor: C.brand },
  busyTitle: { color: "#fff", fontSize: 20, fontWeight: "800", textAlign: "center" },
  busyText: { color: C.brandText, fontSize: 15, textAlign: "center" },
  busyHint: { color: C.brandMuted, fontSize: 13, textAlign: "center", lineHeight: 18 },
  bar: { alignSelf: "stretch", height: 10, borderRadius: 5, backgroundColor: "rgba(0,0,0,0.3)", overflow: "hidden" },
  barFill: { height: "100%", backgroundColor: C.green },
  controls: { flexDirection: "row", alignItems: "center", height: 44, marginTop: 4, gap: 2 },
  eval: { color: C.chalk, fontWeight: "800", fontSize: 15, fontVariant: ["tabular-nums"] },
  panel: { flex: 1, marginTop: 6 },
  foot: { flexDirection: "row", gap: 8, marginTop: 10 },
  bestRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 12, borderRadius: R.ctl, backgroundColor: C.raised },
  bestTitle: { color: C.chalk, fontWeight: "700", fontSize: 15 },
  bestDetail: { color: C.pencil, fontSize: 13.5, marginTop: 1 },
  moveCard: { gap: 8, padding: 12, borderRadius: R.ctl, backgroundColor: C.table, borderLeftWidth: 3 },
  moveHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  badge: { minWidth: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  badgeText: { color: "#fff", fontWeight: "900", fontSize: 12.5 },
  moveTitle: { flex: 1, color: C.chalk, fontSize: 15, fontWeight: "600" },
  score: { color: C.chalk, fontWeight: "800", fontSize: 13.5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: C.inset },
  text: { color: C.chalk2, fontSize: 14.5, lineHeight: 21 },
  small: { color: C.pencil, fontSize: 13.5, lineHeight: 19 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  accRow: { flexDirection: "row", gap: 10 },
  acc: { flex: 1, flexDirection: "row", gap: 8, padding: 10, borderRadius: R.ctl, backgroundColor: C.table },
  sideDot: { width: 12, height: 12, borderRadius: 6, marginTop: 4 },
  dotW: { backgroundColor: "#eee" },
  dotB: { backgroundColor: "#111", borderWidth: 2, borderColor: "#666" },
  accName: { color: C.chalk, fontWeight: "700", fontSize: 14 },
  counts: { flexDirection: "row", gap: 6, marginTop: 6 },
  count: { flexDirection: "row", alignItems: "baseline", gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, backgroundColor: C.inset },
  countSym: { fontSize: 12.5, fontWeight: "900" },
  countNum: { color: C.chalk, fontSize: 13, fontWeight: "800", fontVariant: ["tabular-nums"] },
});
