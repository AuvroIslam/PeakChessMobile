// The live match (the website's MatchPage with its phone layout, PlayPhone): the scoreboard across
// the top (you, the clock, them), the puzzle or the two positions as big as the screen allows, one
// status line under them, and Resign. Then the result. Everything fits on the screen while playing.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, BackHandler, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, usePreventRemove } from "@react-navigation/native";
import { useArena, type ArenaApi, type ArenaItem, type ArenaMode, type MatchInfo } from "../lib/arena";
import { Icon, type IconName } from "../components/Icon";
import { PuzzleBoard, solverSide, type PuzzlePhase } from "../components/PuzzleBoard";
import { PositionPick, type PickSide, type PickVerdict } from "../components/PositionPick";
import { SaveNudge } from "../components/SaveNudge";
import { Btn, Card, PloChip } from "../components/ui";
import { C, F, PAD, R } from "../theme";
import type { StackScreen } from "../nav";
import { IconBadge, TurnChip, formatClock, useNow } from "./arena/common";

type Nav = StackScreen<"Match">["navigation"];

export function MatchScreen({ navigation }: StackScreen<"Match">) {
  const arena = useArena();
  const { status, match, end } = arena;
  const live = status === "countdown" || status === "playing";

  // the lobby owns the search: a new search from here goes back there
  useEffect(() => {
    if ((status === "queued" || status === "connecting") && navigation.isFocused()) navigation.popTo("Tabs", { screen: "Arena" });
  }, [status, navigation]);

  // Android back (or any other way out) during a live match asks first: leaving resigns.
  usePreventRemove(live, () => {
    Alert.alert("Leave the match?", "Leaving now resigns. It counts as a loss.", [
      { text: "Keep playing", style: "cancel" },
      { text: "Resign", style: "destructive", onPress: () => arena.resign() },
    ]);
  });

  // after the match, back clears the result like the Back button does
  const leave = useCallback(() => {
    arena.reset();
    navigation.popTo("Tabs", { screen: "Arena" });
  }, [arena, navigation]);
  useFocusEffect(
    useCallback(() => {
      if (live) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        leave();
        return true;
      });
      return () => sub.remove();
    }, [live, leave]),
  );

  if (status === "ended" && end) return <EndScreen arena={arena} navigation={navigation} onBack={leave} />;
  if (live && match) return <Playing key={match.matchId} arena={arena} match={match} />;

  // the match ended without a result (the connection to it was lost for good)
  const lost = status === "ended" && !end;
  return (
    <Centered>
      <Card style={st.endCard}>
        <IconBadge name={lost ? "warning" : "swords"} />
        <Text style={st.endTitle}>{lost ? "We lost this match" : "No match right now"}</Text>
        <Text style={st.lead}>
          {lost
            ? "The connection to the match server dropped and the result never came. Your PLO did not change."
            : "Start a ranked match from the Arena. We will find you a player near your rating."}
        </Text>
        <Btn title={lost ? "Back to Arena" : "Go to the Arena"} icon="swords" kind="primary" onPress={leave} style={{ marginTop: 6 }} />
      </Card>
    </Centered>
  );
}

function Centered({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[st.screen, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={[st.centered, { paddingBottom: insets.bottom + 16 }]}>{children}</ScrollView>
    </View>
  );
}

/* ======================================================================
   Playing
   ====================================================================== */

const keyOf = (it: ArenaItem | null) => (it ? `${it.matchId}:${it.idx}` : null);

// fixed heights so the board doesn't change size between states
const STATUS_H = 60;
const ACTIONS_H = 40;
const GAP = 8;
// PositionPick around its boards: the question line, each board's label and its "to move" line
const PICK_Q = 38;
const PICK_AROUND = 50;
const PICK_GAP_STACK = 12;
const PICK_GAP_ROW = 10;

function Playing({ arena, match }: { arena: ArenaApi; match: MatchInfo }) {
  const insets = useSafeAreaInsets();
  const { status, item, score } = arena;
  const counting = status === "countdown";
  const clock = counting ? match.durationMs : arena.clockMs;
  const timeUp = !counting && clock <= 0;
  // Back online but the server didn't put us back into the match: it is gone (e.g. a server restart).
  const now = useNow(1000);
  const [backSince, setBackSince] = useState<number | null>(null);
  const back = arena.rejoining && arena.connected;
  useEffect(() => setBackSince(back ? Date.now() : null), [back]);
  const gone = backSince !== null && now - backSince > 5000;
  const locked = timeUp || arena.rejoining;

  // the space between the scoreboard and the status line
  const [stage, setStage] = useState<{ w: number; h: number } | null>(null);
  const onStage = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setStage((s) => (s && Math.abs(s.w - width) < 1 && Math.abs(s.h - height) < 1 ? s : { w: width, h: height }));
  };

  // Keep showing an item until its animation is over, then move to the newest one.
  const [shown, setShown] = useState<ArenaItem | null>(null);
  const [finished, setFinished] = useState<string | null>(null);
  const [phase, setPhase] = useState<PuzzlePhase | null>(null);
  const shownKey = keyOf(shown);
  useEffect(() => {
    if (!item) return;
    if (!shown || shown.matchId !== item.matchId || (finished === keyOf(shown) && keyOf(item) !== keyOf(shown))) {
      setShown(item);
      setPhase(null);
    }
  }, [item, shown, finished]);

  // your answers so far, newest last (green = solved, red = mistake)
  const [log, setLog] = useState<boolean[]>([]);
  const sendMove = arena.sendMove;
  const onMove = useCallback((uci: string) => sendMove(uci), [sendMove]);
  const onFinished = useCallback(
    (solved: boolean) => {
      setFinished(shownKey);
      setLog((l) => [...l, solved]);
    },
    [shownKey],
  );

  // position items: show the verdict for a moment, then the next one
  const [pickV, setPickV] = useState<{ key: string; v: PickVerdict } | null>(null);
  const posVerdict = pickV && pickV.key === shownKey ? pickV.v : null;
  const picking = useRef<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  function onPick(side: PickSide) {
    const key = shownKey;
    if (!key || picking.current === key) return;
    picking.current = key;
    arena
      .sendPick(side)
      .then((v) => {
        const other: PickSide = side === "left" ? "right" : "left";
        const ans: PickSide = v.correct ? side : ((v.solution?.[0] as PickSide | undefined) ?? other);
        setPickV({ key, v: { picked: side, answer: ans } });
        setLog((l) => [...l, v.correct]);
        timers.current.push(setTimeout(() => setFinished(key), 900));
      })
      .catch(() => {
        // no answer: let the player pick again
        picking.current = null;
      });
  }

  function confirmResign() {
    Alert.alert("Resign this match?", "It counts as a loss.", [
      { text: "Keep playing", style: "cancel" },
      { text: "Resign", style: "destructive", onPress: () => arena.resign() },
    ]);
  }

  const kind = shown?.kind ?? match.mode;
  const me = score?.me ?? { solved: 0, mistakes: 0 };
  const opp = score?.opponent ?? { solved: 0, mistakes: 0 };
  const countdown = Math.max(1, Math.min(3, Math.ceil(arena.countdownMs / 1000)));
  // answered the last item of the match: nothing new is coming
  const allDone = Boolean(shownKey) && finished === shownKey && keyOf(item) === shownKey;
  const solver = shown?.kind === "puzzle" ? solverSide(shown.fen, shown.setup) : "white";

  // What the status line says. Nothing while you're simply solving: the turn chip shows whose move.
  let st_: { tone: "good" | "bad" | "neutral"; icon: IconName; title: string; sub?: string } | null = null;
  if (counting) st_ = { tone: "neutral", icon: "swords", title: "Get ready", sub: match.mode === "puzzle" ? "Find the best move in each puzzle. They start easy and get harder." : "Pick the better position each time. They start easy and get harder." };
  else if (timeUp) st_ = { tone: "neutral", icon: "flag", title: "Time is up", sub: "Counting the score…" };
  else if (gone) st_ = { tone: "bad", icon: "warning", title: "This match can't go on", sub: "The match server restarted and lost it. It won't count for your PLO." };
  else if (arena.rejoining) st_ = { tone: "bad", icon: "warning", title: "Connection lost", sub: "Getting you back into the match. Your score is safe." };
  else if (allDone) st_ = { tone: "neutral", icon: "flag", title: "You did them all", sub: "That was the last one. Now the clock decides." };
  else if (kind === "puzzle") {
    if (phase === "solved") st_ = { tone: "good", icon: "correct", title: "Solved" };
    else if (phase === "review" || phase === "failed") st_ = { tone: "bad", icon: "wrong", title: "Not this one", sub: "Here is the right move. The next one comes right after." };
    else if (phase === "checking") st_ = { tone: "neutral", icon: "hint", title: "Checking your move…" };
  } else if (posVerdict) {
    st_ = posVerdict.picked === posVerdict.answer ? { tone: "good", icon: "correct", title: "Correct" } : { tone: "bad", icon: "wrong", title: "Not this one", sub: "The other position was better." };
  }

  // Board sizes from the space we have: a puzzle as wide as the screen unless that's too tall;
  // two positions one under the other or side by side, whichever gives bigger boards.
  let stageView: ReactNode = null;
  if (stage) {
    const W = stage.w;
    const H = stage.h;
    const board = Math.floor(Math.min(W, H));
    if (counting || !shown) {
      stageView = (
        <View style={[st.count, { width: kind === "position" ? W : board, height: board }]}>
          {counting ? (
            <>
              <Text style={st.countText}>Starting in</Text>
              <Text style={st.countNum}>{countdown}</Text>
            </>
          ) : (
            <Text style={st.countText}>{timeUp ? "Time is up" : "Loading the first one…"}</Text>
          )}
        </View>
      );
    } else if (shown.kind === "puzzle") {
      stageView = <PuzzleBoard key={shownKey} size={board} fen={shown.fen} setup={shown.setup} onMove={onMove} onPhase={setPhase} onFinished={onFinished} disabled={locked} reviewStepMs={450} />;
    } else {
      const stack = Math.floor(Math.min(W, (H - PICK_Q - PICK_GAP_STACK) / 2 - PICK_AROUND));
      const rowB = Math.floor(Math.min((W - PICK_GAP_ROW) / 2, H - PICK_Q - PICK_AROUND));
      const row = rowB > stack;
      stageView = (
        <PositionPick
          key={shownKey}
          left={shown.left}
          right={shown.right}
          forSide={shown.forSide}
          disabled={locked}
          verdict={posVerdict}
          onPick={onPick}
          boardSize={Math.max(80, row ? rowB : stack)}
          row={row}
        />
      );
    }
  }

  return (
    <View style={[st.screen, st.play, { paddingTop: insets.top + GAP, paddingBottom: insets.bottom + GAP }]}>
      <Scoreboard match={match} me={me} opp={opp} clock={clock} low={!counting && clock < 20000} counting={counting} />
      <View style={st.stage} onLayout={onStage}>
        {stageView}
      </View>
      <View style={{ height: STATUS_H }}>
        {st_ ? (
          <Status tone={st_.tone} icon={st_.icon} title={st_.title} sub={st_.sub} />
        ) : (
          <View style={st.plain}>
            {shown?.kind === "puzzle" ? <TurnChip side={solver} /> : <Dots log={log} />}
            <View style={{ flex: 1 }} />
            <MistakeCount n={me.mistakes} />
          </View>
        )}
      </View>
      <View style={st.actions}>
        {shown && !counting ? (
          <Text style={st.meta} numberOfLines={1}>
            {shown.kind === "puzzle" ? "Puzzle" : "Position"} {shown.idx + 1}
            {shown.kind === "puzzle" ? ` · Rated ${shown.rating}` : ""}
          </Text>
        ) : null}
        <View style={{ flex: 1, alignItems: "flex-end", paddingHorizontal: 6 }}>{shown?.kind === "puzzle" && <Dots log={log} />}</View>
        <Btn title="Resign" icon="flag" kind="ghost" small disabled={counting || timeUp} onPress={confirmResign} />
      </View>
    </View>
  );
}

/** The last answers as dots (green solved, red mistake), as many as fit on the line. */
function Dots({ log }: { log: boolean[] }) {
  if (!log.length) return null;
  const solved = log.filter(Boolean).length;
  return (
    <View style={st.dots} accessibilityLabel={`Your answers: ${solved} solved, ${log.length - solved} wrong`}>
      {log.slice(-12).map((ok, i) => (
        <View key={i} style={[st.dot, { backgroundColor: ok ? C.green : C.red }]} />
      ))}
    </View>
  );
}

function MistakeCount({ n }: { n: number }) {
  const col = n ? C.red : C.pencil;
  return (
    <View style={st.mistakes} accessibilityLabel={`${n} ${n === 1 ? "mistake" : "mistakes"}`}>
      <Icon name="wrong" size={15} color={col} />
      <Text style={[st.meta, { color: col }]}>
        {n} {n === 1 ? "mistake" : "mistakes"}
      </Text>
    </View>
  );
}

/** The one line under the board: the verdict or what is going on. */
function Status({ tone, icon, title, sub }: { tone: "good" | "bad" | "neutral"; icon: IconName; title: string; sub?: string }) {
  const col = tone === "good" ? C.green : tone === "bad" ? C.red : C.ruleStrong;
  return (
    <View style={[st.status, { borderLeftColor: col }]}>
      <Icon name={icon} size={20} color={tone === "neutral" ? C.pencil : col} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.statusTitle} numberOfLines={1}>
          {title}
        </Text>
        {sub ? (
          <Text style={st.statusSub} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** You on the left, the clock in the middle, them on the right. */
function Scoreboard({
  match,
  me,
  opp,
  clock,
  low,
  counting,
}: {
  match: MatchInfo;
  me: { solved: number; mistakes: number };
  opp: { solved: number; mistakes: number };
  clock: number;
  low: boolean;
  counting: boolean;
}) {
  return (
    <View style={st.bar}>
      <View style={st.side}>
        <Text style={st.name} numberOfLines={1}>
          You
        </Text>
        <View style={st.sideRow}>
          <Text style={[st.score, me.solved > opp.solved && { color: C.green }]}>{me.solved}</Text>
          <PloChip plo={match.me.plo} style={st.chip} />
        </View>
      </View>
      <View style={st.mid}>
        <View style={[st.clock, low && st.clockLow, counting && st.clockIdle]} accessibilityRole="timer" accessibilityLabel={`Time left ${formatClock(clock)}`}>
          <Text style={[st.clockText, counting && { color: C.pencil }]}>{formatClock(clock)}</Text>
        </View>
        {!match.rated && <Text style={st.friendly}>Friendly, not rated</Text>}
      </View>
      <View style={[st.side, { alignItems: "flex-end" }]}>
        <Text style={[st.name, { textAlign: "right" }]} numberOfLines={1}>
          {match.opponent.name}
        </Text>
        <View style={[st.sideRow, { flexDirection: "row-reverse" }]}>
          <Text style={[st.score, opp.solved > me.solved && { color: C.green }]}>{opp.solved}</Text>
          <PloChip plo={match.opponent.plo} style={st.chip} />
        </View>
      </View>
    </View>
  );
}

/* ======================================================================
   The result
   ====================================================================== */

function EndScreen({ arena, navigation, onBack }: { arena: ArenaApi; navigation: Nav; onBack: () => void }) {
  const end = arena.end!;
  const mode: ArenaMode = arena.match?.mode ?? arena.mode ?? "puzzle";
  const title = end.result === "win" ? "You won" : end.result === "loss" ? "You lost" : "It's a draw";
  const delta = Math.round(end.me.ploDelta);
  const after = Math.round(end.me.plo);
  const before = Math.round(end.me.plo - end.me.ploDelta);
  const friendly = arena.match ? !arena.match.rated : false;
  const gap = end.opponent.solved - end.me.solved;
  const lead =
    end.result === "win"
      ? "Nice work. Keep the streak going."
      : end.result === "draw"
        ? "Dead even. Play again to settle it."
        : gap < 0 || (gap === 0 && end.me.solved === 0)
          ? "This one ended early. The next match is a fresh start."
          : gap === 0
            ? "Level on score, but the tie-break went their way."
            : gap === 1
              ? "Close one. The next match is a fresh start."
              : "Not your day. The next match is a fresh start.";
  const mistakes = (n: number) => `${n} ${n === 1 ? "mistake" : "mistakes"}`;
  const badge: IconName = end.result === "win" ? "trophy" : end.result === "loss" ? "flag" : "scale";

  function again() {
    arena.reset();
    if (friendly) arena.createInvite(mode);
    else arena.queue(mode);
    navigation.popTo("Tabs", { screen: "Arena", params: { mode } });
  }

  return (
    <Centered>
      <Card style={st.endCard}>
        <IconBadge name={badge} color={end.result === "win" ? C.green : end.result === "loss" ? C.red : C.chalk} />
        <Text style={[st.endTitle, end.result === "win" && { color: C.green }]}>{title}</Text>
        <Text style={st.lead}>{lead}</Text>
        <View style={st.final}>
          <View style={st.finalSide}>
            <Text style={st.name}>You</Text>
            <Text style={st.finalNum}>{end.me.solved}</Text>
            <Text style={st.tiny}>solved, {mistakes(end.me.mistakes)}</Text>
          </View>
          <Text style={st.vs}>vs</Text>
          <View style={st.finalSide}>
            <Text style={st.name} numberOfLines={1}>
              {end.opponent.name}
            </Text>
            <Text style={st.finalNum}>{end.opponent.solved}</Text>
            <Text style={st.tiny}>solved, {mistakes(end.opponent.mistakes)}</Text>
          </View>
        </View>
        {friendly ? (
          <Text style={st.ploLine}>Friendly match. Your PLO stays {after}.</Text>
        ) : (
          <View style={st.ploRow} accessibilityLabel={`PLO ${before} to ${after}, ${delta < 0 ? "minus" : "plus"} ${Math.abs(delta)}`}>
            <Text style={st.ploLine}>PLO {before}</Text>
            <Icon name="forward" size={20} color={C.pencil} />
            <Text style={st.ploLine}>{after}</Text>
            <Text style={[st.ploLine, { color: delta > 0 ? C.green : delta < 0 ? C.red : C.pencil }]}>
              ({delta < 0 ? "-" : "+"}
              {Math.abs(delta)})
            </Text>
          </View>
        )}
        {!friendly && (
          <View style={{ alignSelf: "stretch" }}>
            <SaveNudge what="this rating" />
          </View>
        )}
        <View style={st.endActions}>
          <Btn title={friendly ? "Rematch: new invite" : "Play again"} icon="restart" kind="primary" onPress={again} flex />
          <Btn title="Back" onPress={onBack} />
        </View>
      </Card>
    </Centered>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.hall },
  play: { paddingHorizontal: PAD, gap: GAP },
  stage: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 0 },
  // scoreboard
  bar: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: C.table, borderRadius: R.plate },
  side: { flex: 1, minWidth: 0, gap: 2 },
  sideRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { color: C.chalk2, fontSize: 13, fontWeight: "700", maxWidth: "100%" },
  score: { fontFamily: F.display, color: C.chalk, fontSize: 28, lineHeight: 32, fontVariant: ["tabular-nums"] },
  chip: { paddingHorizontal: 8, paddingVertical: 3 },
  mid: { alignItems: "center", gap: 4 },
  clock: { minWidth: 92, paddingTop: 7, paddingBottom: 8, paddingHorizontal: 10, backgroundColor: C.chalk, borderRadius: R.ctl, alignItems: "center" },
  clockLow: { backgroundColor: C.red },
  clockIdle: { backgroundColor: C.hall },
  clockText: { fontFamily: F.display, color: C.ink, fontSize: 26, lineHeight: 30, fontVariant: ["tabular-nums"] },
  friendly: { color: C.pencil, fontSize: 10.5, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase" },
  // stage
  count: { alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: C.table, borderRadius: R.plate },
  countNum: { fontFamily: F.display, color: C.chalk, fontSize: 88, lineHeight: 96, fontVariant: ["tabular-nums"] },
  countText: { color: C.pencil, fontSize: 15, fontWeight: "700" },
  // status + actions
  status: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, paddingLeft: 12, paddingRight: 8, backgroundColor: C.table, borderRadius: R.plate, borderLeftWidth: 3 },
  statusTitle: { color: C.chalk, fontSize: 15, fontWeight: "800" },
  statusSub: { color: C.chalk2, fontSize: 12.5, lineHeight: 16 },
  plain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  mistakes: { flexDirection: "row", alignItems: "center", gap: 5, paddingRight: 4 },
  meta: { color: C.pencil, fontSize: 13, fontWeight: "600" },
  actions: { height: ACTIONS_H, flexDirection: "row", alignItems: "center", gap: 8 },
  dots: { flexDirection: "row", flexWrap: "nowrap", gap: 5, overflow: "hidden" },
  dot: { width: 10, height: 10, borderRadius: 5 },
  // the result
  centered: { flexGrow: 1, justifyContent: "center", padding: PAD },
  endCard: { alignItems: "center", gap: 10, padding: 20 },
  endTitle: { fontFamily: F.display, color: C.chalk, fontSize: 26, letterSpacing: -0.5, textAlign: "center", marginTop: 4 },
  lead: { color: C.pencil, fontSize: 14.5, lineHeight: 20, textAlign: "center" },
  final: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, marginTop: 4, backgroundColor: C.hall, borderRadius: R.ctl },
  finalSide: { flex: 1, minWidth: 0, alignItems: "center", gap: 4 },
  finalNum: { fontFamily: F.display, color: C.chalk, fontSize: 34, lineHeight: 38, fontVariant: ["tabular-nums"] },
  tiny: { color: C.pencil, fontSize: 12, textAlign: "center" },
  vs: { color: C.pencil, fontSize: 13, fontWeight: "700" },
  ploRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap", justifyContent: "center" },
  ploLine: { color: C.chalk, fontSize: 20, fontWeight: "800", fontVariant: ["tabular-nums"], textAlign: "center" },
  endActions: { alignSelf: "stretch", flexDirection: "row", gap: 10, marginTop: 6 },
});
