// "Which position is better?": two boards, tap one to answer (the website's PositionPick).
// Until `verdict` arrives the picked board is outlined; then the better one turns green and a wrong
// pick red. On a phone the boards sit one under the other unless `row` is set.
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { C, R } from "../theme";
import { Board } from "./Board";
import { Icon } from "./Icon";

export type PickSide = "left" | "right";

/** `picked` is the board the player chose, `answer` the better one. */
export interface PickVerdict {
  picked: PickSide;
  answer: PickSide;
}

export function PositionPick({
  left,
  right,
  forSide,
  onPick,
  verdict,
  disabled = false,
  boardSize,
  row = false,
}: {
  left: string;
  right: string;
  forSide: "white" | "black";
  onPick: (side: PickSide) => void;
  verdict?: PickVerdict | null;
  disabled?: boolean;
  /** each board's width */
  boardSize: number;
  /** side by side instead of stacked */
  row?: boolean;
}) {
  const [pending, setPending] = useState<PickSide | null>(null);
  useEffect(() => setPending(null), [left, right]);
  const picked = verdict?.picked ?? pending;
  const locked = Boolean(picked) || disabled;

  function choose(s: PickSide) {
    if (locked) return;
    setPending(s);
    onPick(s);
  }

  return (
    <View style={{ gap: 8 }}>
      <View style={st.q}>
        <Text style={st.qText}>Which is better for</Text>
        <View style={[st.chip, forSide === "white" ? st.chipW : st.chipB]}>
          <Text style={[st.chipText, { color: forSide === "white" ? C.ink : C.chalk }]}>{forSide === "white" ? "White" : "Black"}</Text>
        </View>
        <Text style={st.qText}>?</Text>
      </View>
      <View style={{ flexDirection: row ? "row" : "column", gap: row ? 10 : 12 }}>
        {(["left", "right"] as const).map((s) => {
          const label = s === "left" ? "A" : "B";
          const fen = s === "left" ? left : right;
          const toMove = fen.split(" ")[1] === "b" ? "Black" : "White";
          const ring = verdict ? (verdict.answer === s ? C.green : verdict.picked === s ? C.red : "transparent") : picked === s ? C.chalk : "transparent";
          const dim = verdict && verdict.answer !== s && verdict.picked !== s;
          return (
            <View key={s} style={{ width: boardSize }}>
              <View style={st.label}>
                <Text style={st.labelText}>Position {label}</Text>
                <View style={{ flex: 1 }} />
                {verdict?.answer === s && (
                  <View style={st.tag}>
                    <Icon name="correct" size={15} color={C.green} />
                    <Text style={[st.tagText, { color: C.green }]}>Better</Text>
                  </View>
                )}
                {verdict && verdict.picked === s && verdict.answer !== s && (
                  <View style={st.tag}>
                    <Icon name="wrong" size={15} color={C.red} />
                    <Text style={[st.tagText, { color: C.red }]}>Your pick</Text>
                  </View>
                )}
              </View>
              <Pressable
                onPress={() => choose(s)}
                disabled={locked}
                accessibilityRole="button"
                accessibilityLabel={`Choose position ${label}`}
                style={({ pressed }) => [st.boardBtn, { borderColor: ring, opacity: dim ? 0.7 : pressed ? 0.85 : 1 }]}
              >
                <Board fen={fen} size={boardSize - 6} orientation={forSide} still />
              </Pressable>
              <View style={st.foot}>
                <View style={[st.dot, toMove === "White" ? st.dotW : st.dotB]} />
                <Text style={st.footText}>{toMove} to move</Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  q: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  qText: { color: C.chalk, fontSize: 17, fontWeight: "700" },
  chip: { borderRadius: R.mark, paddingHorizontal: 8, paddingVertical: 2 },
  chipW: { backgroundColor: C.chalk },
  chipB: { backgroundColor: "#0e0d0c", borderWidth: 1, borderColor: C.ruleStrong },
  chipText: { fontWeight: "800", fontSize: 14 },
  label: { flexDirection: "row", alignItems: "center", height: 28, gap: 8 },
  labelText: { color: C.chalk, fontSize: 16, fontWeight: "800" },
  tag: { flexDirection: "row", alignItems: "center", gap: 4 },
  tagText: { fontSize: 13, fontWeight: "800" },
  boardBtn: { borderWidth: 3, borderRadius: R.ctl, padding: 0, overflow: "hidden" },
  foot: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 5 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dotW: { backgroundColor: C.chalk },
  dotB: { backgroundColor: "#0e0d0c", borderWidth: 1, borderColor: C.ruleStrong },
  footText: { color: C.pencil, fontSize: 13 },
});
