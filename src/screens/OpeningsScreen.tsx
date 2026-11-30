// Openings (the website's OpeningsPage, phone layout): For White and For Black, one tile per
// opening with the position after its first moves, a tick once practised, level, lines and traps.
import { StyleSheet, Text, View } from "react-native";
import { Chess } from "chess.js";
import { OPENINGS, parseLine, type Opening } from "../data/openings";
import { isDone, useProgress } from "../lib/progress";
import { Board } from "../components/Board";
import { Icon } from "../components/Icon";
import { Press, Screen, TopBar } from "../components/ui";
import { C, F, R } from "../theme";
import type { StackScreen } from "../nav";

/** Plies of the main line shown in each thumbnail. */
const PREVIEW_PLIES = 6;

/** The position after the first few moves of each opening's main line, and those moves as the diagram's caption (computed once). */
const PREVIEW: Record<string, { fen: string; moves: string }> = Object.fromEntries(
  OPENINGS.map((o) => {
    const g = new Chess();
    const parts: string[] = [];
    for (const m of parseLine(o.lines[0].pgn).slice(0, PREVIEW_PLIES)) {
      try {
        g.move(m.san);
      } catch {
        break;
      }
      const ply = parts.length;
      parts.push(ply % 2 === 0 ? `${ply / 2 + 1}.${m.san}` : m.san);
    }
    return [o.id, { fen: g.fen(), moves: parts.join(" ") }];
  }),
);

const SECTIONS = [
  { side: "white", title: "For White" },
  { side: "black", title: "For Black" },
] as const;

const countLabel = (side: "white" | "black") => {
  const n = OPENINGS.filter((o) => o.side === side).length;
  return n === 1 ? "1 opening" : `${n} openings`;
};

export function OpeningsScreen({ navigation }: StackScreen<"Openings">) {
  useProgress();
  const doneCount = OPENINGS.filter((o) => isDone(`opening:${o.id}`)).length;
  return (
    <Screen edges="both" header={<TopBar />}>
      <View style={{ gap: 6 }}>
        <Text style={st.h1}>Openings</Text>
        <Text style={st.lead}>Pick an opening. Learn its moves, then practise them against a club-level opponent.</Text>
        <Text style={st.progress}>
          <Text style={{ color: C.green, fontWeight: "800" }}>
            {doneCount}/{OPENINGS.length}
          </Text>{" "}
          openings practised
        </Text>
      </View>
      {SECTIONS.map((s) => (
        <View key={s.side} style={{ gap: 8, marginTop: 6 }}>
          <View style={st.sectionHead}>
            <View style={[st.sideDot, s.side === "white" ? st.dotWhite : st.dotBlack]} />
            <Text style={st.h2}>{s.title}</Text>
            <Text style={st.count}>{countLabel(s.side)}</Text>
          </View>
          {OPENINGS.filter((o) => o.side === s.side).map((o) => (
            <OpeningTile key={o.id} opening={o} onPress={() => navigation.navigate("Opening", { id: o.id })} />
          ))}
        </View>
      ))}
    </Screen>
  );
}

function OpeningTile({ opening: o, onPress }: { opening: Opening; onPress: () => void }) {
  const done = isDone(`opening:${o.id}`);
  const traps = o.lines.filter((l) => l.kind === "trap").length;
  return (
    <Press onPress={onPress} label={o.name} style={st.tile} scale={0.98}>
      <View style={st.thumb} pointerEvents="none">
        <Board fen={PREVIEW[o.id].fen} size={112} orientation={o.side} still />
      </View>
      <View style={st.text}>
        <View style={st.nameRow}>
          <Text style={st.name} numberOfLines={2}>
            {o.name}
          </Text>
          {done && (
            <View style={st.check} accessibilityLabel="Completed">
              <Icon name="check" size={12} color={C.ink} />
            </View>
          )}
        </View>
        <Text style={st.tagline} numberOfLines={2}>
          {o.tagline}
        </Text>
        <Text style={st.moves} numberOfLines={1}>
          {PREVIEW[o.id].moves}
        </Text>
        <View style={st.metaRow}>
          <Text style={st.meta}>{o.level}</Text>
          <Text style={st.meta}>{o.lines.length} lines</Text>
          {traps > 0 && (
            <View style={st.trap}>
              <Icon name="warning" size={12} color={C.red} />
              <Text style={[st.meta, { color: C.red }]}>{traps === 1 ? "1 trap" : `${traps} traps`}</Text>
            </View>
          )}
        </View>
      </View>
    </Press>
  );
}

const st = StyleSheet.create({
  h1: { fontFamily: F.display, color: C.chalk, fontSize: 26, letterSpacing: -0.6, lineHeight: 31 },
  lead: { color: C.pencil, fontSize: 14.5, lineHeight: 20 },
  progress: { color: C.pencil, fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  sideDot: { width: 14, height: 14, borderRadius: 7 },
  dotWhite: { backgroundColor: "#eee" },
  dotBlack: { backgroundColor: "#111", borderWidth: 2, borderColor: "#666" },
  h2: { fontFamily: F.displayBold, color: C.chalk, fontSize: 19, letterSpacing: -0.3 },
  count: { color: C.pencil, fontSize: 13.5, fontWeight: "600" },
  tile: { flexDirection: "row", alignItems: "center", gap: 14, padding: 12, borderRadius: R.plate, backgroundColor: C.table },
  thumb: { width: 112, height: 112, borderRadius: 6, overflow: "hidden" },
  text: { flex: 1, minWidth: 0, gap: 5 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { flexShrink: 1, color: C.chalk, fontSize: 16, fontWeight: "800", letterSpacing: -0.2 },
  check: { width: 16, height: 16, borderRadius: R.mark, backgroundColor: C.green, alignItems: "center", justifyContent: "center" },
  tagline: { color: C.pencil, fontSize: 13, lineHeight: 17 },
  moves: { color: C.chalk2, fontSize: 13, fontWeight: "600" },
  metaRow: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 2, alignItems: "center" },
  meta: { color: C.pencil, fontSize: 13 },
  trap: { flexDirection: "row", alignItems: "center", gap: 4 },
});
