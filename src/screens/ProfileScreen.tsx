// A player's profile (the website's ProfilePage, phone layout): name and PLO, results, best runs,
// and the last matches. Your own profile adds name editing, sign in / sign out, and tabs for your
// puzzle history and your linked Chess.com and Lichess games. Other players' profiles are read only.
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useAuth } from "../lib/auth";
import { getRecentMatches, matchView, watchProfile, type MatchView, type Profile } from "../lib/profiles";
import { Icon } from "../components/Icon";
import { Avatar } from "../components/Players";
import { Btn, Card, IconBtn, Press, Screen, Skeleton, TopBar } from "../components/ui";
import { C, F, R } from "../theme";
import type { StackScreen } from "../nav";
import { AcctEmpty, Kicker, TabRow, acct, shortDate } from "./account/common";
import { NameEditor } from "./account/NameEditor";
import { HistoryList } from "./account/HistoryList";
import { LinkedGames } from "./account/LinkedGames";

type Tab = "matches" | "puzzles" | "chesscom" | "lichess";
const TABS: { key: Tab; label: string }[] = [
  { key: "matches", label: "Matches" },
  { key: "puzzles", label: "Puzzles" },
  { key: "chesscom", label: "Chess.com" },
  { key: "lichess", label: "Lichess" },
];

export function ProfileScreen({ navigation, route }: StackScreen<"Profile">) {
  const { user, loading, available, isGuest, setName, signOut } = useAuth();
  const uid = route.params?.uid ?? user?.uid ?? null;
  const own = !!user && uid === user.uid;

  const [profile, setProfile] = useState<Profile | null | "missing" | "offline">(null);
  const [matches, setMatches] = useState<MatchView[] | null | "offline">(null);
  const [tab, setTab] = useState<Tab>(route.params?.tab ?? "matches");
  const [leaving, setLeaving] = useState(false);

  const wanted = route.params?.tab;
  useEffect(() => {
    if (wanted) setTab(wanted);
  }, [wanted]);

  useEffect(() => {
    if (!uid) return;
    if (!available) {
      setProfile("offline");
      return;
    }
    setProfile(null);
    let got = false;
    // an offline watch never fails, it just waits (or answers "missing" from an empty cache)
    const timer = setTimeout(() => !got && setProfile("offline"), 8000);
    let stop: (() => void) | undefined;
    try {
      stop = watchProfile(
        uid,
        (p, info) => {
          if (!p && info.fromCache) return; // wait for the server before saying "not found"
          got = true;
          setProfile(p ?? "missing");
        },
        () => setProfile("offline"),
      );
    } catch {
      setProfile("offline");
    }
    return () => {
      clearTimeout(timer);
      stop?.();
    };
  }, [uid, available]);

  useEffect(() => {
    if (!uid) return;
    if (!available) {
      setMatches("offline");
      return;
    }
    let live = true;
    setMatches(null);
    Promise.resolve()
      .then(() => getRecentMatches(uid, 10))
      .then((list) => live && setMatches(list.map((m) => matchView(m, uid))))
      .catch(() => live && setMatches("offline"));
    return () => {
      live = false;
    };
  }, [uid, available]);

  const top = <TopBar title="Profile" right={own ? <IconBtn name="settings" label="Settings" onPress={() => navigation.navigate("Settings", {})} /> : undefined} />;

  if (!uid) {
    return (
      <Screen edges="both" header={top}>
        <Card>
          {loading ? (
            <AcctEmpty icon="user" title="Loading your profile" />
          ) : (
            <AcctEmpty icon="offline" title="Can't reach your account right now" text="You can still play Runs and use Learn. Try again in a moment." />
          )}
        </Card>
      </Screen>
    );
  }

  const p = typeof profile === "object" ? profile : null;
  const winRate = p && p.games > 0 ? Math.round((p.wins / p.games) * 100) : null;

  async function leave() {
    setLeaving(true);
    try {
      await signOut();
      navigation.popToTop();
    } catch {
      setLeaving(false);
    }
  }

  return (
    <Screen edges="both" header={top} contentStyle={{ gap: 12, paddingTop: 4 }}>
      {profile === "missing" && (
        <Card>
          <AcctEmpty
            icon="user"
            title="Player not found"
            text="This profile doesn't exist, or it was removed."
            action={<Btn title="Leaderboard" icon="trophy" onPress={() => navigation.popTo("Tabs", { screen: "Ranks" })} />}
          />
        </Card>
      )}
      {profile === "offline" && (
        <Card>
          <AcctEmpty icon="offline" title="Can't load this profile right now" text="Check your connection and try again." />
        </Card>
      )}
      {profile === null && <Skeleton height={88} style={{ borderRadius: R.plate }} />}

      {p && (
        <>
          <View style={st.head}>
            <Avatar name={p.name} guest={p.guest} size={52} />
            <View style={st.id}>
              {own ? <NameEditor name={p.name} guest={p.guest} onSave={setName} /> : <Text style={st.name} numberOfLines={1}>{p.name}</Text>}
              <Text style={acct.small} numberOfLines={1}>
                {p.guest ? "Guest player" : own && user?.email ? user.email : "Ranked player"}
              </Text>
            </View>
            <View style={st.plo}>
              <Kicker>PLO</Kicker>
              <Text style={st.ploNum}>{Math.round(p.plo)}</Text>
            </View>
          </View>

          {/* a guest's own profile: signing in is the one next step, so it comes right after the name */}
          {own && isGuest && (
            <View style={st.box}>
              <View style={{ gap: 2 }}>
                <Text style={acct.strong}>You're playing as a guest</Text>
                <Text style={acct.small}>Sign in to keep your PLO, runs and matches on any device. Everything you have now comes with you.</Text>
              </View>
              <Btn title="Sign in" icon="signIn" kind="primary" onPress={() => navigation.navigate("SignIn", { mode: "signin" })} />
            </View>
          )}

          <View style={st.stats} accessibilityLabel="Stats">
            <Stat label="Matches" value={p.games} />
            <Stat label="Won" value={p.wins} color={C.green} />
            <Stat label="Lost" value={p.losses} color={C.red} />
            <Stat label="Drawn" value={p.draws} />
            <Stat label="Win rate" value={winRate === null ? "0%" : `${winRate}%`} />
          </View>
          {p.provisional && (
            <View style={st.note}>
              <Icon name="info" size={14} color={C.pencil} />
              <Text style={[acct.tiny, { flex: 1 }]}>Provisional rating: it moves faster over the first matches, then settles.</Text>
            </View>
          )}

          <View style={st.runs}>
            <RunTile title="Puzzle Run" best={p.bestRun.puzzle} onPress={() => navigation.navigate("PuzzleRun")} />
            <RunTile title="Position Run" best={p.bestRun.position} onPress={() => navigation.navigate("PositionRun")} />
          </View>

          {own && !isGuest && (
            <View style={[st.box, st.boxRow]}>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={acct.strong}>Signed in</Text>
                <Text style={acct.small} numberOfLines={1}>
                  {user?.email ?? "Your progress is saved to your account."}
                </Text>
              </View>
              <Btn title="Sign out" icon="signOut" small onPress={leave} busy={leaving} />
            </View>
          )}

          <Card style={{ padding: 14, gap: 12 }}>
            {own ? <TabRow tabs={TABS} value={tab} onChange={setTab} /> : <Text style={st.h2}>Last matches</Text>}
            {own && tab === "puzzles" && <HistoryList uid={uid} />}
            {own && (tab === "chesscom" || tab === "lichess") && <LinkedGames key={tab} site={tab} />}
            {(!own || tab === "matches") && <Matches matches={matches} own={own} />}
          </Card>
        </>
      )}
    </Screen>
  );
}

function Matches({ matches, own }: { matches: MatchView[] | null | "offline"; own: boolean }) {
  if (matches === null)
    return (
      <View style={{ gap: 8 }} accessibilityLabel="Loading">
        <Skeleton height={30} />
        <Skeleton height={30} />
        <Skeleton height={30} />
      </View>
    );
  if (matches === "offline") return <Text style={acct.small}>Can't load matches right now.</Text>;
  if (matches.length === 0) return <Text style={acct.small}>{own ? "No ranked matches yet. Your results show up here after your first one." : "No ranked matches yet."}</Text>;
  return (
    <View>
      {matches.map((m, i) => {
        const delta = Math.round(m.ploDelta);
        return (
          <View key={m.id} style={[st.match, i > 0 && st.rule]}>
            <Text style={[st.result, m.result === "win" && { color: C.green }, m.result === "loss" && { color: C.red }]}>
              {m.result === "win" ? "Won" : m.result === "loss" ? "Lost" : "Draw"}
            </Text>
            <View style={st.opp}>
              <Text style={st.oppName} numberOfLines={1}>
                {m.opponentName || "Opponent"}
              </Text>
              <View style={st.oppMeta}>
                <Icon name={m.mode === "puzzle" ? "target" : "scale"} size={12} color={C.pencil} />
                <Text style={acct.tiny} numberOfLines={1}>
                  {m.mode === "puzzle" ? "Puzzles" : "Positions"}
                  {m.createdAt ? ` · ${shortDate(m.createdAt)}` : ""}
                </Text>
              </View>
            </View>
            <Text style={st.score} accessibilityLabel={`Solved ${m.myScore} to ${m.oppScore}`}>
              {m.myScore}-{m.oppScore}
            </Text>
            {m.friendly ? (
              <Text style={[st.delta, { fontSize: 12.5 }]} accessibilityLabel="Friendly match: not rated">
                Friend
              </Text>
            ) : (
              <Text style={[st.delta, delta > 0 && { color: C.green }, delta < 0 && { color: C.red }]}>{delta > 0 ? `+${delta}` : delta < 0 ? `−${-delta}` : "0"}</Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

function Stat({ label, value, color }: { label: string; value: number | string; color?: string }) {
  return (
    <View style={st.stat}>
      <Text style={[st.statNum, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={st.statLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function RunTile({ title, best, onPress }: { title: string; best: number; onPress: () => void }) {
  return (
    <Press onPress={onPress} label={`${title}, best run ${best}`} style={st.run}>
      {/* the website drops the icon at phone width so the name and number fit */}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={acct.strong} numberOfLines={1}>
          {title}
        </Text>
        <Text style={acct.tiny}>Best run</Text>
      </View>
      <Text style={st.runBest}>{best}</Text>
    </Press>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: R.plate, backgroundColor: C.table },
  id: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: F.display, color: C.chalk, fontSize: 22, lineHeight: 26, letterSpacing: -0.4 },
  plo: { alignItems: "flex-end", flexShrink: 0 },
  ploNum: { fontFamily: F.display, color: C.chalk, fontSize: 26, lineHeight: 29, fontVariant: ["tabular-nums"] },
  box: { gap: 12, padding: 16, borderRadius: R.plate, backgroundColor: C.table },
  boxRow: { flexDirection: "row", alignItems: "center" },
  stats: { flexDirection: "row", gap: 6 },
  stat: { flex: 1, minWidth: 0, alignItems: "center", gap: 2, paddingVertical: 10, paddingHorizontal: 2, borderRadius: R.plate, backgroundColor: C.table },
  statNum: { fontFamily: F.display, color: C.chalk, fontSize: 18, fontVariant: ["tabular-nums"] },
  statLabel: { color: C.pencil, fontSize: 11 },
  note: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: -4, paddingHorizontal: 4 },
  runs: { flexDirection: "row", gap: 6 },
  run: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: R.plate, backgroundColor: C.table },
  runBest: { fontFamily: F.display, color: C.chalk, fontSize: 22, fontVariant: ["tabular-nums"] },
  h2: { fontFamily: F.displayBold, color: C.chalk, fontSize: 17 },
  match: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingVertical: 4 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.rule },
  result: { width: 44, color: C.pencil, fontSize: 13, fontWeight: "800" },
  opp: { flex: 1, minWidth: 0 },
  oppName: { color: C.chalk, fontWeight: "700", fontSize: 15 },
  oppMeta: { flexDirection: "row", alignItems: "center", gap: 4 },
  score: { width: 44, textAlign: "center", color: C.chalk2, fontWeight: "700", fontVariant: ["tabular-nums"] },
  delta: { width: 44, textAlign: "right", color: C.pencil, fontWeight: "800", fontVariant: ["tabular-nums"] },
});
