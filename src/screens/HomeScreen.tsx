// Home (the website's HomePage, phone layout): a greeting from the coach, the arena as the one
// deep-green card, your numbers as widgets, the top 5, picture tiles for the runs and Learn, and
// play-a-friend on the cream card.
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { useAuth } from "../lib/auth";
import { useArena } from "../lib/arena";
import { levelFor, titleFor, useProgress } from "../lib/progress";
import { Icon } from "../components/Icon";
import { ArtBoard } from "../components/ArtBoard";
import { AuthButtons } from "../components/AuthButtons";
import { LeaderLine, LeaderSkeleton, useLeaderboard, useRunBests } from "../components/Players";
import { BOOK_ART, PUZZLE_ART, SCALE_ART } from "../components/tileArt";
import { Btn, Card, CardHead, CountUp, Empty, Mascot, Press, Ring, Screen, Seg, greeting } from "../components/ui";
import { C, F, PAD } from "../theme";
import type { ArenaModeName, TabScreen } from "../nav";

export const HERO_PUZZLE = "4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16";
export const HERO_PAIR = {
  a: "r2rnbk1/p2q1p1p/Bpb1p1p1/1N1p4/3P1B2/1Q2P2P/PPR2PP1/2R3K1 b - - 5 21",
  b: "3r1rk1/1b2npb1/ppq1p1p1/2p1P3/5PPp/2N1B2P/PPP1QK1N/3R1R2 b - - 2 21",
};

const MODES: Record<ArenaModeName, { label: string; title: string; lead: string }> = {
  puzzle: {
    label: "Puzzles",
    title: "Puzzle battles, one on one.",
    lead: "Three minutes, the same puzzles for you and a player near your level. Solve more to win PLO.",
  },
  position: {
    label: "Positions",
    title: "Position battles, one on one.",
    lead: "Three minutes, the same pairs of positions for you and a player near your level. Pick the better one more often to win PLO. A wrong pick costs a point.",
  },
};

// same key as the website's Arena lobby, so both remember one choice
const MODE_KEY = "chessmove.arena.mode";
export function loadMode(): ArenaModeName {
  return localStorage.getItem(MODE_KEY) === "position" ? "position" : "puzzle";
}
export function saveMode(m: ArenaModeName) {
  localStorage.setItem(MODE_KEY, m);
}

export function HomeScreen({ navigation }: TabScreen<"Home">) {
  const { user, profile, isGuest } = useAuth();
  const arena = useArena();
  const [mode, setMode] = useState<ArenaModeName>(loadMode);
  const bests = useRunBests();
  const progress = useProgress();
  const lvl = levelFor(progress.xp);
  const { load, retry } = useLeaderboard(5);

  /** Straight into the queue; the Arena tab shows the search (and cancel). */
  function playRanked() {
    const s = arena.status;
    if (s === "countdown" || s === "playing") return navigation.navigate("Match");
    if (s !== "queued") arena.queue(mode);
    navigation.navigate("Tabs", { screen: "Arena", params: { mode } });
  }
  function pick(m: ArenaModeName) {
    setMode(m);
    saveMode(m);
  }

  const name = !profile || isGuest ? null : profile.name.split(/\s+/)[0];
  const games = profile?.games ?? 0;
  const wins = profile?.wins ?? 0;
  const coachLine = !profile
    ? "Solve faster than your opponent and the rating is yours."
    : games === 0
      ? "Win your first match and you're on the leaderboard."
      : `Your PLO is ${Math.round(profile.plo)}. Let's push it higher.`;

  return (
    <Screen>
      {/* the coach says hello */}
      <View style={st.greet}>
        <Mascot size={46} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.greetTitle} numberOfLines={1}>
            {greeting()}
            {name ? (
              <>
                , <Text style={{ color: C.green }}>{name}</Text>
              </>
            ) : null}
          </Text>
          <Text style={st.greetLine} numberOfLines={2}>
            {coachLine}
          </Text>
        </View>
        {progress.streak > 0 && (
          <View style={st.streak} accessibilityLabel={`${progress.streak}-day streak`}>
            <Icon name="flame" size={17} color={C.gold} />
            <Text style={st.streakNum}>{progress.streak}</Text>
          </View>
        )}
        <AuthButtons />
      </View>

      {/* the arena: the one deep-green card */}
      <Card tone="brand" style={st.hero}>
        <View style={st.heroArt} pointerEvents="none">
          {mode === "puzzle" ? (
            <ArtBoard key="p" fen={HERO_PUZZLE} size={104} tilt={8} marks={["e8"]} />
          ) : (
            <View style={{ width: 120, height: 104 }}>
              <ArtBoard key="b" fen={HERO_PAIR.b} size={80} tilt={14} style={{ position: "absolute", right: 0, top: 0 }}>
                <PairTag t="B" />
              </ArtBoard>
              <ArtBoard key="a" fen={HERO_PAIR.a} size={80} tilt={-6} style={{ position: "absolute", left: 0, top: 22 }}>
                <PairTag t="A" />
              </ArtBoard>
            </View>
          )}
        </View>
        <View style={st.heroHead}>
          <Text style={st.heroTitle}>{MODES[mode].title}</Text>
        </View>
        <Text style={st.heroLead}>{MODES[mode].lead}</Text>
        <Seg
          options={[
            { key: "puzzle", label: MODES.puzzle.label, icon: "target" },
            { key: "position", label: MODES.position.label, icon: "scale" },
          ]}
          value={mode}
          onChange={pick}
          style={{ marginTop: 14 }}
        />
        <View style={st.heroActions}>
          <Btn title="Play ranked" icon="swords" kind="primary" big onPress={playRanked} flex />
          <View style={st.heroMeta}>
            <Icon name="timer" size={15} color={C.brandMuted} />
            <Text style={{ color: C.brandMuted, fontSize: 14, fontWeight: "600" }}>3 min</Text>
          </View>
        </View>
      </Card>

      {/* your numbers */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -PAD }} contentContainerStyle={{ paddingHorizontal: PAD, gap: 10 }}>
        <Widget onPress={() => navigation.navigate("Profile", {})} name="PLO rating" cap={games ? `${games} ${games === 1 ? "match" : "matches"}` : "Play to get rated"}>
          {profile ? <CountUp value={Math.round(profile.plo)} style={st.big} /> : <Text style={[st.big, { color: C.pencil }]}>----</Text>}
        </Widget>
        <Widget onPress={() => navigation.navigate("Profile", {})} name="Wins" cap={games ? `${wins} of ${games}` : "None yet"}>
          <Ring value={games ? wins / games : 0}>{games ? `${Math.round((wins / games) * 100)}%` : "0"}</Ring>
        </Widget>
        <Widget onPress={() => navigation.navigate("PuzzleRun")} name="Puzzle Run" cap="Best score">
          <CountUp value={bests.puzzle} style={[st.big, !bests.puzzle && { color: C.pencil }]} />
        </Widget>
        <Widget onPress={() => navigation.navigate("PositionRun")} name="Position Run" cap="Best score">
          <CountUp value={bests.position} style={[st.big, !bests.position && { color: C.pencil }]} />
        </Widget>
        <Widget onPress={() => navigation.navigate("Tabs", { screen: "Learn" })} name={`Level ${lvl.level}`} cap={titleFor(lvl.level)}>
          <Ring value={lvl.into / lvl.need} tone="gold">
            {lvl.level}
          </Ring>
        </Widget>
      </ScrollView>

      {/* top 5 */}
      <Card style={{ paddingHorizontal: 12 }}>
        <View style={{ paddingHorizontal: 6 }}>
          <CardHead title="Top players" more="See all" onMore={() => navigation.navigate("Tabs", { screen: "Ranks" })} />
        </View>
        {load.state === "loading" && <LeaderSkeleton rows={5} />}
        {load.state === "offline" && <Empty icon="offline" text="Can't load the leaderboard right now." action={<Btn title="Try again" small onPress={retry} />} />}
        {load.state === "ready" && load.data.length === 0 && <Empty icon="trophy" text="No one is ranked yet. Win a match and take first place." />}
        {load.state === "ready" && load.data.map((r, i) => <LeaderLine key={r.uid || i} row={r} rank={i + 1} me={r.uid === user?.uid} compact first={i === 0} />)}
      </Card>

      {/* everything else, as pictures */}
      <View style={st.tiles}>
        <Tile title="Puzzle Run" sub={<>Best <Text style={st.subB}>{bests.puzzle}</Text></>} art={PUZZLE_ART} onPress={() => navigation.navigate("PuzzleRun")} />
        <Tile title="Position Run" sub={<>Best <Text style={st.subB}>{bests.position}</Text></>} art={SCALE_ART} onPress={() => navigation.navigate("PositionRun")} />
        <Tile title="Learn" sub="Openings, plans, endgames" art={BOOK_ART} onPress={() => navigation.navigate("Tabs", { screen: "Learn" })} />
        <Tile title="Leaderboard" sub="Top 100 by PLO" mascot onPress={() => navigation.navigate("Tabs", { screen: "Ranks" })} />
      </View>

      <Card tone="cream" style={{ gap: 12 }}>
        <View>
          <Text style={st.friendTitle}>Play a friend</Text>
          <Text style={st.friendSub}>Send a code. Same puzzles and clock, no rating.</Text>
        </View>
        <Btn title="Make a code" icon="people" kind="cream" onPress={() => navigation.navigate("Tabs", { screen: "Arena", params: { mode, invite: true } })} />
      </Card>
    </Screen>
  );
}

function PairTag({ t }: { t: string }) {
  return (
    <View style={st.pairTag}>
      <Text style={st.pairTagText}>{t}</Text>
    </View>
  );
}

function Widget({ children, name, cap, onPress }: { children: React.ReactNode; name: string; cap: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} label={name} style={st.widget}>
      <View style={st.widgetArt}>{children}</View>
      <Text style={st.widgetName} numberOfLines={1}>
        {name}
      </Text>
      <Text style={st.widgetCap} numberOfLines={1}>
        {cap}
      </Text>
    </Press>
  );
}

function Tile({ title, sub, art, mascot, onPress }: { title: string; sub: React.ReactNode; art?: string; mascot?: boolean; onPress: () => void }) {
  return (
    <Press onPress={onPress} label={title} style={st.tile}>
      <Text style={st.tileTitle}>{title}</Text>
      <Text style={st.tileSub} numberOfLines={1}>
        {sub}
      </Text>
      <View style={st.tileStage}>
        {art ? (
          <SvgXml xml={art} width="118%" height="100%" style={{ position: "absolute", bottom: -6, left: -10 }} />
        ) : mascot ? (
          <View style={{ position: "absolute", bottom: -14, right: -8 }}>
            <Mascot size={104} />
          </View>
        ) : null}
      </View>
    </Press>
  );
}

const st = StyleSheet.create({
  greet: { flexDirection: "row", alignItems: "center", gap: 12 },
  greetTitle: { fontFamily: F.display, color: C.chalk, fontSize: 22, letterSpacing: -0.5 },
  greetLine: { color: C.pencil, fontSize: 13.5, lineHeight: 18 },
  streak: { flexDirection: "row", alignItems: "center", gap: 3 },
  streakNum: { color: C.chalk, fontWeight: "800", fontSize: 15 },
  hero: { padding: 20, minHeight: 300 },
  heroArt: { position: "absolute", top: 16, right: 14 },
  // the title sits beside the art; the lead starts below the art so they never overlap
  heroHead: { minHeight: 112, marginRight: 118, justifyContent: "center" },
  heroTitle: { fontFamily: F.display, color: C.brandText, fontSize: 25, lineHeight: 29, letterSpacing: -0.6 },
  heroLead: { color: C.brandMuted, fontSize: 14.5, lineHeight: 20, marginTop: 10 },
  heroActions: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 16 },
  heroMeta: { flexDirection: "row", alignItems: "center", gap: 5 },
  pairTag: { position: "absolute", left: -6, top: -6, width: 22, height: 22, borderRadius: 6, backgroundColor: "#141312", alignItems: "center", justifyContent: "center" },
  pairTagText: { color: C.sheet, fontFamily: F.display, fontSize: 13 },
  big: { fontFamily: F.display, fontSize: 30, color: C.chalk, letterSpacing: -0.8, fontVariant: ["tabular-nums"] },
  widget: { width: 124, minHeight: 132, borderRadius: 18, backgroundColor: C.table, alignItems: "center", justifyContent: "flex-end", paddingHorizontal: 8, paddingTop: 14, paddingBottom: 12, gap: 2 },
  widgetArt: { height: 58, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  widgetName: { color: C.chalk, fontWeight: "700", fontSize: 13.5 },
  widgetCap: { color: C.pencil, fontSize: 12 },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  // two to a row: each starts at 40% and grows to share what's left after the gap
  tile: { flexBasis: "40%", flexGrow: 1, minHeight: 186, borderRadius: 20, backgroundColor: C.table, paddingHorizontal: 16, paddingTop: 16, overflow: "hidden" },
  tileTitle: { color: C.chalk, fontSize: 17, fontWeight: "800", letterSpacing: -0.3 },
  tileSub: { color: C.pencil, fontSize: 13, marginTop: 2 },
  subB: { color: C.chalk, fontWeight: "700" },
  tileStage: { flex: 1, minHeight: 104 },
  friendTitle: { fontFamily: F.displayBold, color: C.ink, fontSize: 20 },
  friendSub: { color: C.creamMuted, fontSize: 14, marginTop: 2 },
});
