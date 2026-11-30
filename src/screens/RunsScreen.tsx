// Runs (the website's RunsPage, phone layout): the two solo runs as big picture cards, each with its
// rules, the best score and Start run. Runs are practice: they don't change the PLO.
import { StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { Icon, type IconName } from "../components/Icon";
import { AuthButtons } from "../components/AuthButtons";
import { useRunBests } from "../components/Players";
import { PUZZLE_ART, SCALE_ART } from "../components/tileArt";
import { BrandGlow, Btn, CountUp, Mascot, Press, Screen } from "../components/ui";
import type { RunType } from "../lib/profiles";
import { C, F } from "../theme";
import type { TabScreen } from "../nav";

export const RUN_INFO: Record<RunType, { title: string; icon: IconName; short: string; long: string }> = {
  puzzle: {
    title: "Puzzle Run",
    icon: "target",
    short: "Solve puzzles that get harder each time.",
    long: "Starts easy. Each puzzle you solve makes the next one harder. A wrong move costs a life.",
  },
  position: {
    title: "Position Run",
    icon: "scale",
    short: "Pick the better position, again and again.",
    long: "Two positions, pick the better one. The gaps get smaller as you go. A wrong pick costs a life.",
  },
};

export function RunsScreen({ navigation }: TabScreen<"Runs">) {
  const bests = useRunBests();
  return (
    <Screen>
      <View style={st.head}>
        <Mascot size={46} />
        <Text style={st.h1}>Runs</Text>
        <AuthButtons />
      </View>
      <Text style={st.lead}>Practice on your own. It gets harder as you go, and runs don't change your PLO.</Text>

      <RunCard type="puzzle" best={bests.puzzle} brand art={PUZZLE_ART} onStart={() => navigation.navigate("PuzzleRun")} />
      <RunCard type="position" best={bests.position} art={SCALE_ART} onStart={() => navigation.navigate("PositionRun")} />

      <View style={st.note}>
        <Icon name="info" size={16} color={C.pencil} />
        <Text style={st.noteText}>Your best score shows on your profile and on Home.</Text>
      </View>
    </Screen>
  );
}

function RunCard({ type, best, brand, art, onStart }: { type: RunType; best: number; brand?: boolean; art: string; onStart: () => void }) {
  const info = RUN_INFO[type];
  const text = brand ? C.brandText : C.chalk;
  const muted = brand ? C.brandMuted : C.pencil;
  return (
    <Press onPress={onStart} label={`${info.title}. Start run`} style={[st.card, brand && st.brand]} scale={0.98}>
      {brand && <BrandGlow />}
      {/* the picture on the right, cut off by the card's edges */}
      <View style={st.stage} pointerEvents="none">
        <SvgXml xml={art} width="50%" height={140} style={st.pic} />
      </View>
      <Text style={[st.title, { color: text }]}>{info.title}</Text>
      <Text style={[st.long, { color: muted }]}>{info.long}</Text>
      <View style={st.best}>
        <CountUp value={best} style={[st.bestNum, { color: text }]} />
        <Text style={[st.bestLabel, { color: text }]}>Best</Text>
      </View>
      <View style={{ flex: 1, minHeight: 16 }} />
      <Btn title="Start run" icon="start" kind={brand ? "primary" : "raised"} big onPress={onStart} style={{ alignSelf: "flex-start" }} />
    </Press>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  h1: { flex: 1, fontFamily: F.display, color: C.chalk, fontSize: 25, letterSpacing: -0.6 },
  lead: { color: C.chalk2, fontSize: 14, lineHeight: 20, marginTop: -4 },
  card: { minHeight: 280, padding: 20, borderRadius: 22, backgroundColor: C.table, overflow: "hidden" },
  brand: { backgroundColor: C.brand },
  stage: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  pic: { position: "absolute", right: 4, bottom: 78 },
  title: { fontFamily: F.display, fontSize: 24, letterSpacing: -0.6 },
  long: { marginTop: 8, maxWidth: "48%", fontSize: 14, lineHeight: 20 },
  best: { flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 14 },
  bestNum: { fontFamily: F.display, fontSize: 38, lineHeight: 42, letterSpacing: -1.2, fontVariant: ["tabular-nums"] },
  note: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  noteText: { flex: 1, color: C.pencil, fontSize: 13.5 },
  bestLabel: { fontSize: 12, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", opacity: 0.7 },
});
