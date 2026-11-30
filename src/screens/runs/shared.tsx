// Shared by both solo runs (the website's PuzzleRunPage.tsx helpers and PlayPhone.tsx, phone layout):
// 3 lives, start at the easiest item of the bank, a little harder after every solve; the slim bar
// on top (run name, score, lives), the status line under the board, and the "Run over" card.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { StackParams } from "../../nav";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../lib/auth";
import { getLocalRunBest, saveRunBest, type RunType } from "../../lib/profiles";
import { Icon, type IconName } from "../../components/Icon";
import { SaveNudge } from "../../components/SaveNudge";
import { Btn, Card, IconBtn, Press, Skeleton } from "../../components/ui";
import { C, F, PAD, R } from "../../theme";

export const LIVES = 3;
/** Space between the bar, the board, the status line and the footer. */
export const GAP = 8;
/** Height kept for the status line under the board. */
export const STATUS_H = 56;
/** Height of the footer row (End run, the game link). */
export const FOOT_H = 36;

/* ------------------------------------------------------------------ difficulty curve (website lib/curve.ts) */

const WARMUP = 12;
const WARMUP_STEP = 25;
const STEP = 15;

/** Target rating for item `i` (0-based), starting from the easiest rating in the bank (`min`). */
function curveTarget(min: number, i: number): number {
  if (i < WARMUP) return min + i * WARMUP_STEP;
  return min + (WARMUP - 1) * WARMUP_STEP + (i - WARMUP + 1) * STEP;
}

/** The closest unused item to the target rating (one of the 3 closest, so runs differ). */
function pickNext<T extends { id: string; rating: number }>(bank: T[], target: number, used: Set<string>): T | null {
  let pool = bank.filter((x) => !used.has(x.id));
  if (!pool.length) {
    used.clear();
    pool = bank;
  }
  if (!pool.length) return null;
  const sorted = [...pool].sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target));
  const best = Math.abs(sorted[0].rating - target);
  const near = sorted.slice(0, 3).filter((x) => Math.abs(x.rating - target) <= best + 40);
  const pick = near[Math.floor(Math.random() * near.length)] ?? sorted[0];
  used.add(pick.id);
  return pick;
}

/* ------------------------------------------------------------------ hooks */

/** Loads a practice bank; `retry` tries again after a failed load. */
export function useBank<T>(load: () => Promise<T[]>) {
  const [bank, setBank] = useState<T[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setError(false);
    load()
      .then((list) => {
        if (!alive) return;
        if (list.length) setBank(list);
        else setError(true);
      })
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
    // `load` is a module-level function
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  return { bank, error, retry: () => setAttempt((a) => a + 1) };
}

export function useRun<T extends { id: string; rating: number }>(bank: T[] | null, type: RunType) {
  const auth = useAuth();
  // the account's best, or this phone's if that is higher (e.g. accounts were offline)
  const bestNow = Math.max(auth.profile?.bestRun?.[type] ?? 0, getLocalRunBest(type));
  const [stage, setStage] = useState<"intro" | "play" | "over">("intro");
  const [lives, setLives] = useState(LIVES);
  const [solved, setSolved] = useState(0);
  const [target, setTarget] = useState(0);
  const [current, setCurrent] = useState<T | null>(null);
  const [bestBefore, setBestBefore] = useState(0);
  const [count, setCount] = useState(0); // items shown so far in this run
  const used = useRef(new Set<string>());
  // the easiest rating in the bank: the curve starts there (very easy warm-up, then a slow climb)
  const min = useMemo(() => (bank && bank.length ? Math.min(...bank.map((x) => x.rating)) : 0), [bank]);

  function start() {
    if (!bank) return;
    used.current = new Set();
    const t = curveTarget(min, 0);
    setLives(LIVES);
    setSolved(0);
    setTarget(t);
    setBestBefore(bestNow);
    setCurrent(pickNext(bank, t, used.current));
    setCount(1);
    setStage("play");
  }
  function solve() {
    if (!bank) return;
    const t = curveTarget(min, solved + 1);
    setSolved((s) => s + 1);
    setTarget(t);
    setCurrent(pickNext(bank, t, used.current));
    setCount((c) => c + 1);
  }
  /** a mistake: one life less. Returns the lives left. */
  function miss(): number {
    const left = Math.max(0, lives - 1);
    setLives(left);
    return left;
  }
  function advance() {
    if (!bank) return;
    setCurrent(pickNext(bank, target, used.current));
    setCount((c) => c + 1);
  }
  function finish() {
    setStage("over");
  }

  return { stage, lives, solved, current, count, bestNow, bestBefore, start, solve, miss, advance, finish };
}

/* ------------------------------------------------------------------ the bar on top */

/** The hearts, on the same line as the numbers next to them. */
export function Lives({ left }: { left: number }) {
  return (
    <View style={st.lives} accessibilityLabel={`${left} ${left === 1 ? "life" : "lives"} left`}>
      {Array.from({ length: LIVES }, (_, i) => (
        <View key={i} style={{ opacity: i < left ? 1 : 0.55 }}>
          <Icon name="heart" size={18} color={i < left ? C.red : C.ruleStrong} />
        </View>
      ))}
    </View>
  );
}

/** The slim bar of a solo run: back, name and item, then the score and the lives. */
export function RunBar({ title, sub, solved, best, lives, onBack }: { title: string; sub?: string; solved: number; best: number; lives: number; onBack: () => void }) {
  return (
    <View style={st.bar}>
      <IconBtn name="back" label="Back to Runs" onPress={onBack} size={20} />
      <View style={st.barTitle}>
        <Text style={st.barTitleB} numberOfLines={1}>
          {title}
        </Text>
        {sub ? (
          <Text style={st.barTitleSub} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      <Stat label="Solved">
        <Text style={[st.statNum, { color: C.green }]}>{solved}</Text>
      </Stat>
      <Stat label="Best">
        <Text style={st.statNum}>{best}</Text>
      </Stat>
      <Stat label="Lives">
        <Lives left={lives} />
      </Stat>
    </View>
  );
}

/** One column of the bar: the value on a fixed-height line, the label under it. */
function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={st.stat}>
      <View style={st.statLine}>{children}</View>
      <Text style={st.statLabel}>{label}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ the line under the board */

/** "White to move" / "Black to move" in the side's own colour. */
export function TurnChip({ side }: { side: "white" | "black" }) {
  const white = side === "white";
  return (
    <View style={[st.chip, white ? st.chipW : st.chipB]}>
      <View style={[st.disc, white ? st.discW : st.discB]} />
      <Text style={[st.chipText, { color: white ? C.ink : C.chalk }]}>{white ? "White" : "Black"} to move</Text>
    </View>
  );
}

/** The verdict (or, while playing, `lead` on its own) plus the next step. */
export function Status({ tone, title, sub, lead, action }: { tone: "good" | "bad" | "plain"; title?: string; sub?: string; lead?: ReactNode; action?: ReactNode }) {
  if (tone === "plain")
    return (
      <View style={st.statusSlot}>
        <View style={[st.status, st.statusPlain]}>
          {lead}
          <View style={{ flex: 1 }} />
          {action}
        </View>
      </View>
    );
  const col = tone === "good" ? C.green : C.red;
  return (
    <View style={st.statusSlot}>
      <View style={[st.status, { borderLeftColor: col }]}>
        <Icon name={tone === "good" ? "correct" : "wrong"} size={20} color={col} />
        <View style={st.statusText}>
          {title ? <Text style={st.statusTitle}>{title}</Text> : null}
          {sub ? <Text style={st.statusSub}>{sub}</Text> : null}
        </View>
        {action}
      </View>
    </View>
  );
}

/** "Next" (or "See result") with the arrow after the word. */
export function NextBtn({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} label={title} scale={0.96}>
      <View style={st.next}>
        <Text style={st.nextText}>{title}</Text>
        <Icon name="forward" size={18} color={C.ink} />
      </View>
    </Press>
  );
}

/** Under the status line: the game the item came from (once answered) and End run. */
export function RunFoot({ gameUrl, onEnd }: { gameUrl?: string | null; onEnd: () => void }) {
  return (
    <View style={st.foot}>
      {gameUrl ? (
        <Pressable onPress={() => void Linking.openURL(gameUrl).catch(() => undefined)} hitSlop={8} accessibilityRole="link" style={{ flexShrink: 1 }}>
          <Text style={st.gameLink} numberOfLines={1}>
            See the game this came from
          </Text>
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }} />
      <Btn title="End run" icon="flag" kind="ghost" small onPress={onEnd} />
    </View>
  );
}

/* ------------------------------------------------------------------ whole-screen states */

/** The frame of a run screen: safe areas and the page colour. */
export function RunFrame({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[st.frame, { paddingTop: insets.top + GAP, paddingBottom: insets.bottom + GAP }]}>{children}</View>;
}

/** While the bank loads: the shape of the play screen. If it can't load: why, and Try again. */
export function RunLoading({ title, error, onRetry, onBack }: { title: string; error: boolean; onRetry: () => void; onBack: () => void }) {
  if (error)
    return (
      <RunFrame>
        <View style={st.center}>
          <Card style={st.overCard}>
            <View style={st.close}>
              <IconBtn name="close" label="Close and go back to Runs" onPress={onBack} size={20} color={C.pencil} />
            </View>
            <Badge name="warning" tone="bad" />
            <Text style={st.overTitle}>{title}</Text>
            <Text style={st.overLead}>Couldn't load this run. Check your connection and try again.</Text>
            <Btn title="Try again" icon="restart" kind="primary" onPress={onRetry} style={{ alignSelf: "stretch", marginTop: 6 }} />
          </Card>
        </View>
      </RunFrame>
    );
  return (
    <RunFrame>
      <View style={{ paddingHorizontal: PAD, gap: GAP, flex: 1 }} accessibilityLabel="Loading">
        <Skeleton height={52} />
        <Skeleton style={{ flex: 1, maxHeight: 420 }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, height: STATUS_H }}>
          <ActivityIndicator color={C.pencil} />
          <Text style={st.loading}>Loading…</Text>
        </View>
      </View>
    </RunFrame>
  );
}

function Badge({ name, tone }: { name: IconName; tone?: "bad" | "good" }) {
  return (
    <View style={st.badge}>
      <Icon name={name} size={29} color={tone === "bad" ? C.red : tone === "good" ? C.green : C.chalk2} />
    </View>
  );
}

/** After the third mistake (or End run): the score, the best, and saving a new best. */
export function RunOver({ type, solved, bestBefore, onAgain, unit }: { type: RunType; solved: number; bestBefore: number; onAgain: () => void; unit: string }) {
  const nav = useNavigation<NativeStackNavigationProp<StackParams>>();
  const isNew = solved > bestBefore;
  const saved = useRef(false);
  useEffect(() => {
    if (!isNew || saved.current) return;
    saved.current = true;
    Promise.resolve()
      .then(() => saveRunBest(type, solved))
      .catch((e) => console.warn("Could not save the run best", e));
  }, [isNew, type, solved]);
  const lead = isNew
    ? "Saved to your profile. Go again and push it higher."
    : bestBefore > 0 && solved >= bestBefore - 2
      ? `So close to your best of ${bestBefore}. One more go?`
      : "Every run trains your eye. Go again and beat it.";
  return (
    <RunFrame>
      <ScrollView contentContainerStyle={st.overScroll} showsVerticalScrollIndicator={false}>
        <Card style={st.overCard}>
          <View style={st.close}>
            <IconBtn name="close" label="Close and go back to Runs" onPress={() => nav.popTo("Tabs", { screen: "Runs" })} size={20} color={C.pencil} />
          </View>
          <Badge name={isNew ? "trophy" : "target"} tone={isNew ? "good" : undefined} />
          <Text style={st.overTitle}>Run over</Text>
          <Text style={st.overBig}>{solved}</Text>
          <Text style={st.overUnit}>{unit}</Text>
          <View style={st.overBest}>
            <Icon name={isNew ? "star" : "trophy"} size={17} color={isNew ? C.green : C.pencil} />
            <Text style={[st.overBestText, isNew && { color: C.green }]}>{isNew ? "New best" : `Best: ${Math.max(bestBefore, solved)}`}</Text>
          </View>
          <Text style={st.overLead}>{lead}</Text>
          <View style={{ alignSelf: "stretch" }}>
            <SaveNudge what="your best score" />
          </View>
          <Btn title="Play again" icon="restart" kind="primary" big onPress={onAgain} style={{ alignSelf: "stretch" }} />
        </Card>
      </ScrollView>
    </RunFrame>
  );
}

const st = StyleSheet.create({
  frame: { flex: 1, backgroundColor: C.hall },
  center: { flex: 1, justifyContent: "center", paddingHorizontal: PAD },

  bar: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingLeft: 2, paddingRight: 12, marginHorizontal: PAD, backgroundColor: C.table, borderRadius: R.plate },
  barTitle: { flex: 1, minWidth: 0, gap: 1 },
  barTitleB: { color: C.chalk, fontSize: 15, fontWeight: "800" },
  barTitleSub: { color: C.pencil, fontSize: 12, fontWeight: "600" },
  stat: { alignItems: "center", gap: 3 },
  statLine: { height: 20, flexDirection: "row", alignItems: "center", justifyContent: "center" },
  statNum: { color: C.chalk, fontSize: 17, lineHeight: 20, fontWeight: "800", fontVariant: ["tabular-nums"] },
  statLabel: { color: C.pencil, fontSize: 10, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase" },
  lives: { flexDirection: "row", alignItems: "center", gap: 2 },

  chip: { flexDirection: "row", alignItems: "center", gap: 8, height: 32, paddingLeft: 10, paddingRight: 14, borderRadius: 999 },
  chipW: { backgroundColor: C.chalk },
  chipB: { backgroundColor: "#0e0d0c", borderWidth: 1, borderColor: C.ruleStrong },
  disc: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  discW: { backgroundColor: C.chalk, borderColor: C.ink },
  discB: { backgroundColor: "#0e0d0c", borderColor: C.chalk },
  chipText: { fontSize: 14, fontWeight: "800" },

  statusSlot: { minHeight: STATUS_H },
  status: {
    flex: 1,
    minHeight: STATUS_H,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 6,
    paddingLeft: 12,
    paddingRight: 8,
    backgroundColor: C.table,
    borderRadius: R.plate,
    borderLeftWidth: 3,
    borderLeftColor: "transparent",
  },
  statusPlain: { backgroundColor: "transparent", paddingLeft: 0, paddingRight: 0, borderLeftWidth: 0 },
  statusText: { flex: 1, minWidth: 0, gap: 1 },
  statusTitle: { color: C.chalk, fontSize: 15, fontWeight: "800" },
  statusSub: { color: C.chalk2, fontSize: 13, lineHeight: 17 },
  next: { flexDirection: "row", alignItems: "center", gap: 6, height: 42, paddingHorizontal: 16, borderRadius: R.ctl, backgroundColor: C.green },
  nextText: { color: C.ink, fontSize: 15, fontWeight: "800" },

  foot: { flexDirection: "row", alignItems: "center", gap: 10, height: FOOT_H },
  gameLink: { color: C.pencil, fontSize: 13, textDecorationLine: "underline" },
  loading: { color: C.pencil, fontSize: 14, fontWeight: "600" },

  overScroll: { flexGrow: 1, justifyContent: "center", paddingHorizontal: PAD, paddingVertical: GAP },
  overCard: { alignItems: "center", gap: 10, paddingTop: 24, paddingHorizontal: 20, paddingBottom: 20 },
  close: { position: "absolute", top: 8, right: 8, zIndex: 2 },
  badge: { width: 52, height: 52, borderRadius: R.ctl, backgroundColor: C.raised, alignItems: "center", justifyContent: "center" },
  overTitle: { fontFamily: F.display, color: C.chalk, fontSize: 26, letterSpacing: -0.6, marginTop: 4 },
  overBig: { fontFamily: F.display, color: C.chalk, fontSize: 56, lineHeight: 62, fontVariant: ["tabular-nums"] },
  overUnit: { color: C.pencil, fontSize: 14.5, marginTop: -6 },
  overBest: { flexDirection: "row", alignItems: "center", gap: 6 },
  overBestText: { color: C.pencil, fontSize: 15, fontWeight: "700" },
  overLead: { color: C.pencil, fontSize: 13.5, lineHeight: 19, textAlign: "center" },
});
