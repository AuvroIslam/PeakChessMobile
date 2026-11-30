// Learn (the website's LearnPage, phone layout): the coach's head, your level on the cream card,
// and the three courses as tall picture tiles. Openings runs in the app; Middlegame and Endgames
// use the engine and the AI coach, so their tiles open the website.
import { Linking, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { OPENINGS } from "../data/openings";
import { MIDDLEGAME_LESSONS } from "../data/middlegame";
import { ENDGAME_DRILLS } from "../data/endgames";
import { levelFor, titleFor, useProgress, type Progress } from "../lib/progress";
import { SITE_BASE } from "../lib/api";
import { Icon, type IconName } from "../components/Icon";
import { AuthButtons } from "../components/AuthButtons";
import { Card, Mascot, Press, Screen } from "../components/ui";
import { CourseArt, LevelRing, type ArtArrow } from "./learn/parts";
import { C, F, PAD } from "../theme";
import type { TabScreen } from "../nav";

const LINE_COUNT = OPENINGS.reduce((n, o) => n + o.lines.length, 0);

interface Course {
  key: "openings" | "middlegame" | "endgames";
  icon: IconName;
  title: string;
  meta: string;
  text: string;
  done: [number, number];
  /** not in the app yet: opens this page of the website */
  web?: string;
  art: { fen: string; view: [string, string]; arrows: ArtArrow[]; marks?: string[]; spots?: string[] };
}

function doneOf(progress: Progress, keys: string[]) {
  return keys.filter((k) => progress.done[k]).length;
}

export function LearnScreen({ navigation }: TabScreen<"Learn">) {
  const progress = useProgress();
  const { level, into, need } = levelFor(progress.xp);
  const { width } = useWindowDimensions();
  // the art window: 252 wide like the website, narrower on small phones (card padding 18 each side)
  const artWidth = Math.min(252, width - PAD * 2 - 36);

  const courses: Course[] = [
    {
      key: "openings",
      icon: "openings",
      title: "Openings",
      meta: `${OPENINGS.length} openings, ${LINE_COUNT} lines`,
      text: "Learn the lines club players really play, then drill them.",
      done: [doneOf(progress, OPENINGS.map((o) => `opening:${o.id}`)), OPENINGS.length],
      // the Italian: the bishop on c4 eyes f7, Black's weak spot
      art: {
        fen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3",
        view: ["b7", "g4"],
        arrows: [{ from: "c4", to: "f7", tone: "idea" }],
        marks: ["f7"],
      },
    },
    {
      key: "middlegame",
      icon: "middlegame",
      title: "Middlegame",
      meta: `${MIDDLEGAME_LESSONS.length} lessons and a quiz`,
      text: "Learn to spot who's better and why, then make a plan.",
      done: [doneOf(progress, MIDDLEGAME_LESSONS.map((l) => `lesson:${l.id}`)), MIDDLEGAME_LESSONS.length],
      web: `${SITE_BASE}/middlegame`,
      // a plan: the knight heads for the d5 hole, where no pawn can chase it
      art: {
        fen: "r2q1rk1/pp2bppp/3p1n2/4p3/4P3/2N5/PPP2PPP/R2Q1RK1 w - - 0 1",
        view: ["b6", "g3"],
        arrows: [{ from: "c3", to: "d5" }],
        spots: ["d5"],
      },
    },
    {
      key: "endgames",
      icon: "endgames",
      title: "Endgames",
      meta: `${ENDGAME_DRILLS.length} drills`,
      text: "Play the must-know endgames against Stockfish until you win them every time.",
      done: [doneOf(progress, ENDGAME_DRILLS.map((d) => `drill:${d.id}`)), ENDGAME_DRILLS.length],
      web: `${SITE_BASE}/endgames`,
      // king and pawn: the king walks in front, the pawn runs to e8
      art: {
        fen: "8/5k2/8/3KP3/8/8/8/8 w - - 0 1",
        view: ["b8", "g5"],
        arrows: [
          { from: "d5", to: "d6" },
          { from: "e5", to: "e8", tone: "idea" },
        ],
        spots: ["e8"],
      },
    },
  ];

  function open(c: Course) {
    if (c.web) void Linking.openURL(c.web);
    else navigation.navigate("Openings");
  }

  return (
    <Screen>
      {/* hub head */}
      <View style={st.head}>
        <Mascot size={52} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.h1}>Learn</Text>
          <Text style={st.lead}>Lessons and drills to get stronger between matches.</Text>
        </View>
        <AuthButtons />
      </View>

      {/* the level: the screen's one cream card */}
      <Card tone="cream" style={st.level}>
        <View accessible accessibilityLabel={`Level ${level}. ${progress.xp} XP. Finish lessons and drills to level up.`}>
          <LevelRing value={into / need}>
            <Text style={st.levelNum}>{level}</Text>
          </LevelRing>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.levelTitle}>
            Level {level} <Text style={st.levelName}>{titleFor(level)}</Text>
          </Text>
          <View style={st.xpBar} accessibilityLabel={`${into} of ${need} XP to the next level`}>
            <View style={[st.xpFill, { width: `${(into / need) * 100}%` }]} />
          </View>
          <Text style={st.levelSub}>
            {need - into} XP to level {level + 1}. Finish lessons and drills to earn it.
          </Text>
        </View>
        {progress.streak > 0 && (
          <View style={st.streak} accessibilityLabel={`${progress.streak}-day streak`}>
            <Icon name="flame" size={18} color="#ff9a4d" />
            <Text style={st.streakNum}>{progress.streak}</Text>
          </View>
        )}
      </Card>

      <Text style={st.label}>Courses</Text>
      <View style={{ gap: 12 }}>
        {courses.map((c) => (
          <Press key={c.key} onPress={() => open(c)} label={c.web ? `${c.title}, on the website` : c.title} style={st.course} scale={0.98}>
            <View style={st.courseTop}>
              <View style={st.badge}>
                <Icon name={c.icon} size={22} color={C.green} />
              </View>
              <View style={st.chips}>
                {c.done[0] > 0 && (
                  <View style={st.done} accessibilityLabel={`${c.done[0]} of ${c.done[1]} finished`}>
                    <Text style={st.doneText}>
                      {c.done[0]}/{c.done[1]}
                    </Text>
                  </View>
                )}
                {c.web && (
                  <View style={st.web}>
                    <Text style={st.webText}>On the website</Text>
                    <Icon name="forward" size={14} color={C.pencil} />
                  </View>
                )}
              </View>
            </View>
            <Text style={st.courseTitle}>{c.title}</Text>
            <Text style={st.courseMeta}>{c.meta}</Text>
            <Text style={st.courseText}>{c.text}</Text>
            <View style={st.stage}>
              <CourseArt {...c.art} width={artWidth} tilt={-3} />
            </View>
          </Press>
        ))}
      </View>
    </Screen>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  h1: { fontFamily: F.display, color: C.chalk, fontSize: 26, letterSpacing: -0.6, lineHeight: 31 },
  lead: { color: C.pencil, fontSize: 13.5, lineHeight: 18 },
  level: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
  levelNum: { fontFamily: F.display, fontSize: 24, color: C.ink },
  levelTitle: { fontFamily: F.display, fontSize: 20, color: C.ink, letterSpacing: -0.4 },
  levelName: { fontFamily: F.displayBold, fontSize: 18, color: C.creamMuted },
  xpBar: { height: 10, marginTop: 9, marginBottom: 7, borderRadius: 5, backgroundColor: "rgba(33, 31, 28, 0.12)", overflow: "hidden" },
  xpFill: { height: "100%", borderRadius: 5, backgroundColor: "#5e9a34" },
  levelSub: { color: C.creamMuted, fontSize: 13, lineHeight: 18 },
  streak: { flexDirection: "row", alignItems: "center", gap: 5, height: 40, paddingHorizontal: 12, borderRadius: 12, backgroundColor: C.ink },
  streakNum: { fontFamily: F.display, fontSize: 18, color: C.sheet },
  label: { fontFamily: F.displayBold, color: C.chalk, fontSize: 20, marginTop: 12 },
  course: { borderRadius: 20, backgroundColor: C.table, paddingTop: 18, paddingHorizontal: 18, paddingBottom: 16, overflow: "hidden" },
  courseTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  chips: { flexDirection: "row", alignItems: "center", gap: 6 },
  badge: { width: 42, height: 42, borderRadius: 12, backgroundColor: C.raised, alignItems: "center", justifyContent: "center" },
  done: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, backgroundColor: C.greenWash },
  doneText: { color: C.green, fontSize: 13, fontWeight: "800", fontVariant: ["tabular-nums"] },
  web: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, backgroundColor: C.raised },
  webText: { color: C.pencil, fontSize: 12.5, fontWeight: "700" },
  courseTitle: { color: C.chalk, fontSize: 21, fontWeight: "800", letterSpacing: -0.4 },
  courseMeta: { color: C.pencil, fontSize: 13, marginTop: 2 },
  courseText: { color: C.chalk2, fontSize: 14, lineHeight: 20, marginTop: 8 },
  stage: { height: 190, marginTop: 12, alignItems: "center", justifyContent: "flex-end", paddingBottom: 6 },
});
