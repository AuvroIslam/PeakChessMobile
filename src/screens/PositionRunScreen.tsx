// Position Run (the website's PositionRunPage, phone layout): two positions, tap the better one.
// 3 lives; the gaps get smaller as you go. The boards sit one under the other, sized so both fit on
// the screen (the website's phone layouts: side by side, stacked big, stacked to fit).
import { useEffect, useMemo, useRef, useState } from "react";
import { LayoutAnimation, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { loadPracticePositions } from "../lib/banks";
import { sounds } from "../lib/sound";
import { useSettings } from "../lib/settings";
import { Icon, type IconName } from "../components/Icon";
import { PositionPick, type PickSide, type PickVerdict } from "../components/PositionPick";
import { FOOT_H, GAP, NextBtn, RunBar, RunFoot, RunFrame, RunLoading, RunOver, STATUS_H, Status, useBank, useRun } from "./runs/shared";
import { C, PAD, R } from "../theme";
import type { StackScreen } from "../nav";

/**
 * "Which is better" on a phone, three layouts (website PlayPhone.tsx):
 *   row:   side by side (small, both in view)
 *   stack: one under the other, each as wide as the phone (scroll between them)
 *   fit:   one under the other, sized so both fit on the screen
 * The choice is remembered on this phone (same key as the website).
 */
type PickLayout = "row" | "stack" | "fit";
const PICK_KEY = "chessmove.pick.layout";
const LAYOUTS: { id: PickLayout; icon: IconName; label: string }[] = [
  { id: "row", icon: "columns", label: "Side by side" },
  { id: "stack", icon: "rows", label: "One under the other, big" },
  { id: "fit", icon: "fit", label: "One under the other, both on screen" },
];

function usePickLayout(): [PickLayout, (l: PickLayout) => void] {
  const [layout, setLayoutState] = useState<PickLayout>(() => {
    try {
      const v = localStorage.getItem(PICK_KEY);
      return v === "row" || v === "stack" ? v : "fit";
    } catch {
      return "fit";
    }
  });
  const setLayout = (l: PickLayout) => {
    setLayoutState(l);
    try {
      localStorage.setItem(PICK_KEY, l);
    } catch {
      /* storage blocked: the choice lasts until the app closes */
    }
  };
  return [layout, setLayout];
}

/** Three small toggle keys, one per layout (no menu). */
function LayoutToggle({ layout, onChange }: { layout: PickLayout; onChange: (l: PickLayout) => void }) {
  return (
    <View style={st.layouts} accessibilityRole="radiogroup" accessibilityLabel="Board layout">
      {LAYOUTS.map((l) => {
        const on = layout === l.id;
        return (
          <Pressable
            key={l.id}
            onPress={() => onChange(l.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={l.label}
            style={[st.layoutKey, on && { backgroundColor: C.hall }]}
          >
            <Icon name={l.icon} size={18} color={on ? C.chalk : C.pencil} />
          </Pressable>
        );
      })}
    </View>
  );
}

// PositionPick's own heights around the boards: the question, two labels and two "to move" lines
const PICK_Q = 34; // question row and its gap
const PICK_EACH = 52; // label (28) and foot (24) per board
const PICK_GAP = 12; // between the two boards when stacked
const ROW_GAP = 10;
const MAX_BOARD = 460;
const MIN_FIT = 120;

export function PositionRunScreen({ navigation }: StackScreen<"PositionRun">) {
  const { bank, error, retry } = useBank(loadPracticePositions);
  const run = useRun(bank, "position");
  const cur = run.current;
  const [layout, setLayout] = usePickLayout();
  const motion = useSettings().motion;
  const { width } = useWindowDimensions();
  const [scrollH, setScrollH] = useState(0);
  // the answer and the explanation's height belong to one item (run.count), so a new item starts clean
  const [whyState, setWhyState] = useState({ n: 0, h: 0 });
  const whyH = whyState.n === run.count ? whyState.h : 0;
  const scroller = useRef<ScrollViewInstance>(null);

  // straight into the run once the positions are here (the rules are on the Runs card)
  useEffect(() => {
    if (bank && run.stage === "intro") run.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bank, run.stage]);

  // show A and B on random sides, so the answer isn't always the top board
  const swapped = useMemo(() => Math.random() < 0.5, [run.count]); // eslint-disable-line react-hooks/exhaustive-deps
  const [picked, setPicked] = useState<{ n: number; v: PickVerdict } | null>(null);
  const verdict = picked && picked.n === run.count ? picked.v : null;

  const back = () => navigation.goBack();

  if (run.stage === "intro") return <RunLoading title="Position Run" error={error} onRetry={retry} onBack={back} />;
  if (run.stage === "over" || !cur)
    return <RunOver type="position" solved={run.solved} bestBefore={run.bestBefore} onAgain={run.start} unit={run.solved === 1 ? "position solved" : "positions solved"} />;

  const item = cur;
  const left = swapped ? item.b : item.a;
  const right = swapped ? item.a : item.b;
  const answer: PickSide = (item.answer === "a") !== swapped ? "left" : "right";
  // the explanation says "A" and "B" for the bank's own order; the boards show A on top (or left)
  const label = { A: swapped ? "B" : "A", B: swapped ? "A" : "B" };
  const explanation = (item.explanation ?? "").replace(/\b([AB])\b/g, (m) => label[m as "A" | "B"]);
  const right_ = verdict !== null && verdict.picked === verdict.answer;
  const out = run.lives === 0;
  const solvedNow = run.solved + (right_ ? 1 : 0);
  const verdictTitle = right_ ? "Correct" : out ? "Out of lives" : "Not this one";
  const concept = item.concept ? item.concept.replace(/\.$/, "") : "";
  const hasWhy = Boolean(concept || explanation);

  function onPick(side: PickSide) {
    if (verdict) return;
    setPicked({ n: run.count, v: { picked: side, answer } });
    if (side === answer) sounds.success();
    else {
      sounds.wrong();
      run.miss();
    }
  }
  function next() {
    if (right_) run.solve();
    else if (out) run.finish();
    else run.advance();
  }
  function onWhyLayout(h: number) {
    if (Math.abs(h - whyH) < 1) return;
    if (layout === "fit" && motion !== "reduced") LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setWhyState({ n: run.count, h });
    // stacked big: bring the explanation into view under the boards
    if (layout === "stack") setTimeout(() => scroller.current?.scrollToEnd({ animated: motion !== "reduced" }), 60);
  }

  // board sizes for the chosen layout
  const full = Math.min(width - 2 * PAD, MAX_BOARD);
  let boardSize: number;
  if (layout === "row") boardSize = Math.floor((width - 2 * PAD - ROW_GAP) / 2);
  else if (layout === "stack") boardSize = full;
  else {
    const why = verdict && whyH ? whyH + ROW_GAP : 0;
    const avail = scrollH - 2 * GAP - PICK_Q - 2 * PICK_EACH - PICK_GAP - why;
    boardSize = Math.floor(Math.max(MIN_FIT, Math.min(full, avail / 2)));
  }

  return (
    <RunFrame>
      <RunBar title={`Position ${run.count}`} sub={item.rating ? `Rated ${item.rating}` : undefined} solved={solvedNow} best={Math.max(run.bestBefore, solvedNow)} lives={run.lives} onBack={back} />
      <ScrollView ref={scroller} style={{ flex: 1 }} contentContainerStyle={st.scroll} onLayout={(e) => setScrollH(e.nativeEvent.layout.height)} showsVerticalScrollIndicator={false}>
        {(scrollH > 0 || layout !== "fit") && (
          <View style={layout === "fit" ? { alignSelf: "center" } : undefined}>
            <PositionPick key={run.count} left={left} right={right} forSide={item.forSide} onPick={onPick} verdict={verdict} boardSize={boardSize} row={layout === "row"} />
          </View>
        )}
        {verdict && hasWhy && (
          <View style={st.why} onLayout={(e) => onWhyLayout(e.nativeEvent.layout.height)}>
            <Text style={st.whyText}>
              {concept ? <Text style={st.whyConcept}>{concept}. </Text> : null}
              {explanation}
            </Text>
          </View>
        )}
      </ScrollView>
      <View style={st.bottom}>
        {verdict ? (
          <Status tone={right_ ? "good" : "bad"} title={verdictTitle} action={<NextBtn title={out && !right_ ? "See result" : "Next"} onPress={next} />} />
        ) : (
          <Status tone="plain" lead={<LayoutToggle layout={layout} onChange={setLayout} />} />
        )}
        <RunFoot gameUrl={verdict ? item.gameUrl : null} onEnd={run.finish} />
      </View>
    </RunFrame>
  );
}

const st = StyleSheet.create({
  scroll: { paddingHorizontal: PAD, paddingVertical: GAP, gap: ROW_GAP },
  bottom: { paddingHorizontal: PAD, gap: GAP, minHeight: STATUS_H + FOOT_H + GAP },
  why: { backgroundColor: C.table, borderRadius: R.ctl, paddingVertical: 10, paddingHorizontal: 12 },
  whyText: { color: C.chalk2, fontSize: 14, lineHeight: 20 },
  whyConcept: { color: C.chalk, fontWeight: "800" },
  layouts: { flexDirection: "row", padding: 3, gap: 2, borderRadius: R.ctl, backgroundColor: C.table },
  layoutKey: { width: 40, height: 36, borderRadius: R.ctl - 2, alignItems: "center", justifyContent: "center" },
});
