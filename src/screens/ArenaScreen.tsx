// The Arena lobby (the website's ArenaPage, phone layout): pick puzzles or positions, play ranked,
// watch the search, play a friend with a code, and your PLO with your last matches underneath.
// When a match is found this tab moves the player onto the Match screen.
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Share, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { useArena, type ArenaApi } from "../lib/arena";
import { useAuth } from "../lib/auth";
import { getRecentMatches, matchView, type MatchView } from "../lib/profiles";
import { SITE_BASE } from "../lib/api";
import { sounds } from "../lib/sound";
import { Icon, type IconName } from "../components/Icon";
import { AuthButtons } from "../components/AuthButtons";
import { Btn, Card, CardHead, CountUp, Mascot, Press, Seg, Skeleton } from "../components/ui";
import { C, F, PAD, R } from "../theme";
import type { ArenaModeName, TabScreen } from "../nav";
import { loadMode, saveMode } from "./HomeScreen";
import { Note, Pulse, formatClock, useNow } from "./arena/common";

const MODES: { key: ArenaModeName; label: string; icon: IconName; hint: string }[] = [
  { key: "puzzle", label: "Puzzles", icon: "target", hint: "Find the best move. Most solved wins." },
  { key: "position", label: "Positions", icon: "scale", hint: "Pick the better position. Most right wins." },
];

export function ArenaScreen({ navigation, route }: TabScreen<"Arena">) {
  const arena = useArena();
  const auth = useAuth();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const scroll = useRef<ScrollViewInstance>(null);
  const [mode, setModeState] = useState<ArenaModeName>(() => route.params?.mode ?? loadMode());
  const setMode = (m: ArenaModeName) => {
    setModeState(m);
    saveMode(m);
  };

  const { status } = arena;
  const now = useNow(1000);

  // Params from Home: `mode` picks the battle, `invite` makes a friend code (the website's ?invite=1).
  const [wantInvite, setWantInvite] = useState<ArenaModeName | null>(null);
  const pMode = route.params?.mode;
  const pInvite = route.params?.invite;
  useEffect(() => {
    if (!pMode && !pInvite) return;
    const m = pMode ?? mode;
    if (pMode) setModeState(pMode);
    if (pInvite) setWantInvite(m);
    navigation.setParams({ mode: undefined, invite: undefined });
    scroll.current?.scrollTo({ y: 0, animated: true });
  }, [pMode, pInvite, mode, navigation]);

  const ready = !auth.loading && Boolean(auth.user);
  useEffect(() => {
    if (!wantInvite || !ready) return;
    setWantInvite(null);
    if (status === "countdown" || status === "playing" || arena.invite || arena.inviting) return;
    arena.createInvite(wantInvite);
  }, [wantInvite, ready, status, arena]);

  // a match was found: go to the board (only from here, so it doesn't fire from another tab)
  const notified = useRef<string | null>(null);
  const matchId = arena.match?.matchId ?? null;
  useEffect(() => {
    if (!focused || (status !== "countdown" && status !== "playing")) return;
    if (matchId && notified.current !== matchId) {
      notified.current = matchId;
      sounds.notify();
    }
    navigation.navigate("Match");
  }, [focused, status, matchId, navigation]);

  // The socket opens on its own once the account is known. Not up after a few seconds, or
  // "connecting" for too long, means the arena can't be reached.
  const mountedAt = useRef(Date.now());
  const connectingSince = useRef<number | null>(null);
  if (status === "connecting") connectingSince.current ??= Date.now();
  else connectingSince.current = null;
  const stuck = connectingSince.current !== null && now - connectingSince.current > 8000;
  const down = !arena.connected && !auth.loading && now - mountedAt.current > 6000;
  const accountsDown = !auth.available;
  const offline = Boolean(arena.error) || stuck || (down && status === "idle") || accountsDown;

  const profile = auth.profile;
  const plo = profile?.plo ?? arena.match?.me.plo ?? null;
  const searching = !arena.invite && !arena.inviting && (status === "queued" || (status === "connecting" && !offline));
  const inviting = Boolean(arena.invite) || arena.inviting === "create";
  const joining = arena.inviting === "join";
  const searchMode = arena.mode ?? mode;
  const lobby = !inviting && !joining && !searching;
  // A result the server kept for us while we were gone (e.g. the 15 s disconnect loss).
  const missed = status === "ended" && arena.end && !arena.match ? arena.end : null;

  const recent = useRecentMatches(arena.end?.matchId ?? null);

  return (
    <View style={[st.screen, { paddingTop: insets.top }]}>
      <ScrollView ref={scroll} contentContainerStyle={st.content} keyboardShouldPersistTaps="handled">
        <View style={st.head}>
          <Mascot size={46} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.title}>Arena</Text>
            <Text style={st.lead} numberOfLines={2}>
              Ranked battles against a player near your rating.
            </Text>
          </View>
          <AuthButtons />
        </View>

        <Card style={st.card}>
          {inviting ? (
            <InviteCard arena={arena} now={now} />
          ) : joining ? (
            <View style={st.center}>
              <Pulse icon="people" calm />
              <Text style={st.h2}>Joining your friend's match</Text>
              <Text style={st.muted}>The match starts as soon as you're in.</Text>
              <Btn title="Cancel" icon="close" onPress={() => arena.cancelInvite()} style={st.centerBtn} />
            </View>
          ) : searching ? (
            <View style={st.center}>
              <Pulse icon="knight" calm={status === "connecting"} />
              {status === "connecting" ? (
                <>
                  <Text style={st.h2}>Connecting to the arena</Text>
                  <Text style={st.muted}>This takes a second or two.</Text>
                </>
              ) : (
                <>
                  <Text style={st.h2}>Looking for a player</Text>
                  <Text style={st.muted}>
                    {searchMode === "puzzle" ? "Puzzle match" : "Position match"} near {Math.round(plo ?? 100)}
                    {arena.range ? ` (±${Math.round(arena.range)})` : ""}
                  </Text>
                  <Text style={st.wait}>Waited {formatClock(arena.waitedMs || 0)}</Text>
                </>
              )}
              <Btn title="Cancel" icon="close" onPress={() => arena.cancel()} style={st.centerBtn} />
            </View>
          ) : (
            <>
              <View style={{ gap: 8 }}>
                <Seg tone="dark" options={MODES} value={mode} onChange={setMode} />
                <Text style={st.hint}>{MODES.find((m) => m.key === mode)?.hint}</Text>
              </View>
              <View style={st.facts}>
                <Fact icon="zap" text={`3 minutes on the clock. ${mode === "puzzle" ? "Puzzles" : "Positions"} start easy and get harder.`} />
                <Fact icon="people" text="You face a player near your rating." />
                <Fact icon="trophy" text="Win to raise your PLO. A wrong answer costs time, not the match." />
              </View>
              {offline ? (
                <Note
                  tone="bad"
                  icon="warning"
                  title={accountsDown ? "Accounts are offline" : "The arena is offline right now"}
                  sub={`${accountsDown ? "We can't reach the account server, so ranked games are paused." : (arena.error ?? "We can't reach the match server.")} Try again in a minute, or warm up with a Run.`}
                />
              ) : !ready ? (
                <Note
                  icon="people"
                  title={auth.loading ? "Getting your account ready" : "You are not signed in yet"}
                  sub={auth.loading ? "One moment, then you can play." : "Restart the app to play as a guest, or sign in."}
                />
              ) : arena.inviteError ? (
                <Note tone="bad" icon="people" title="Couldn't start the friend match" sub={arena.inviteError} />
              ) : missed ? (
                <Note
                  tone={missed.result === "win" ? "good" : missed.result === "loss" ? "bad" : "neutral"}
                  icon="flag"
                  title="Your last match ended while you were away"
                  sub={`${missed.result === "win" ? "You won" : missed.result === "loss" ? "You lost" : "It was a draw"} ${missed.me.solved}-${missed.opponent.solved} against ${missed.opponent.name}. PLO ${Math.round(missed.me.plo)} (${missed.me.ploDelta < 0 ? "-" : "+"}${Math.abs(Math.round(missed.me.ploDelta))}).`}
                />
              ) : null}
              <Btn
                title={offline && ready && !accountsDown ? "Try again" : "Play ranked"}
                icon="swords"
                kind="primary"
                big
                disabled={!ready || accountsDown}
                onPress={() => arena.queue(mode)}
              />
              {auth.isGuest && ready && (
                <Text style={[st.small, { textAlign: "center" }]}>
                  You are playing as a guest.{" "}
                  <Text style={st.link} onPress={() => navigation.navigate("SignIn", { mode: "signin" })}>
                    Sign in
                  </Text>{" "}
                  to keep your PLO and get on the leaderboard.
                </Text>
              )}
            </>
          )}
        </Card>

        {lobby && (
          <Card tone="cream" style={{ gap: 12 }}>
            <View>
              <Text style={st.friendTitle}>Play a friend</Text>
              <Text style={st.friendSub}>Friend matches use the same {mode === "puzzle" ? "puzzles" : "positions"} and clock, but don't change your PLO.</Text>
            </View>
            <Btn title="Play a friend" icon="people" kind="cream" disabled={!ready || accountsDown} onPress={() => arena.createInvite(mode)} />
            <JoinForm tone="cream" disabled={!ready || accountsDown} onJoin={(code) => arena.joinInvite(code)} />
          </Card>
        )}

        {profile && (
          <Press onPress={() => navigation.navigate("Profile", {})} label="Your rating" scale={0.98}>
            <Card style={st.ploCard}>
              <View style={{ flex: 1 }}>
                <Text style={st.ploLabel}>Your PLO</Text>
                <CountUp value={Math.round(profile.plo)} style={st.ploNum} />
                <Text style={st.small}>
                  {profile.games ? `${profile.games} ranked ${profile.games === 1 ? "match" : "matches"}` : "Win your first match and you're on the leaderboard."}
                </Text>
              </View>
              <Stat label="Won" value={profile.wins} tone={C.green} />
              <Stat label="Lost" value={profile.losses} tone={C.red} />
              <Stat label="Draw" value={profile.draws} />
            </Card>
          </Press>
        )}

        {auth.user && (
          <Card style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
            <CardHead title="Last matches" more={Array.isArray(recent) && recent.length ? "See all" : undefined} onMore={() => navigation.navigate("Profile", { tab: "matches" })} />
            {recent === null && (
              <View style={{ gap: 8, paddingBottom: 10 }}>
                <Skeleton height={40} />
                <Skeleton height={40} />
                <Skeleton height={40} />
              </View>
            )}
            {recent === "offline" && <Text style={[st.small, { paddingBottom: 10 }]}>Can't load matches right now.</Text>}
            {Array.isArray(recent) && recent.length === 0 && <Text style={[st.small, { paddingBottom: 10 }]}>No ranked matches yet. Your results show up here after your first one.</Text>}
            {Array.isArray(recent) && recent.map((m, i) => <MatchRow key={m.id} m={m} first={i === 0} />)}
          </Card>
        )}
      </ScrollView>
    </View>
  );
}

/** Your last 5 matches; loads again whenever the tab comes into view and after a match ends. */
function useRecentMatches(lastEnd: string | null): MatchView[] | null | "offline" {
  const { user, available } = useAuth();
  const uid = user?.uid ?? null;
  const [matches, setMatches] = useState<MatchView[] | null | "offline">(null);
  const [tick, setTick] = useState(0);
  useFocusEffect(useCallback(() => setTick((t) => t + 1), []));
  // the server writes the match a moment after it sends the result
  useEffect(() => {
    if (!lastEnd) return;
    const t = setTimeout(() => setTick((x) => x + 1), 2500);
    return () => clearTimeout(t);
  }, [lastEnd]);
  useEffect(() => {
    if (!uid) return;
    if (!available) {
      setMatches("offline");
      return;
    }
    let live = true;
    Promise.resolve()
      .then(() => getRecentMatches(uid, 5))
      .then((list) => {
        if (live) setMatches(list.map((m) => matchView(m, uid)));
      })
      .catch(() => {
        // keep what we showed before; only an empty screen says "can't load"
        if (live) setMatches((prev) => (Array.isArray(prev) ? prev : "offline"));
      });
    return () => {
      live = false;
    };
  }, [uid, available, tick]);
  return matches;
}

function Fact({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={st.fact}>
      <Icon name={icon} size={18} color={C.pencil} />
      <Text style={st.factText}>{text}</Text>
    </View>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <View style={st.stat}>
      <Text style={[st.statNum, value > 0 && tone ? { color: tone } : null]}>{value}</Text>
      <Text style={st.statLabel}>{label}</Text>
    </View>
  );
}

function MatchRow({ m, first }: { m: MatchView; first: boolean }) {
  const delta = Math.round(m.ploDelta);
  const date = m.createdAt ? new Date(m.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : null;
  return (
    <View style={[st.row, !first && st.rowRule]}>
      <Text style={[st.result, m.result === "win" && { color: C.green }, m.result === "loss" && { color: C.red }]}>{m.result === "win" ? "Won" : m.result === "loss" ? "Lost" : "Draw"}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.opp} numberOfLines={1}>
          {m.opponentName || "Opponent"}
        </Text>
        <View style={st.oppMeta}>
          <Icon name={m.mode === "puzzle" ? "target" : "scale"} size={12} color={C.pencil} />
          <Text style={st.tiny} numberOfLines={1}>
            {m.mode === "puzzle" ? "Puzzles" : "Positions"}
            {date ? ` · ${date}` : ""}
          </Text>
        </View>
      </View>
      <Text style={st.score}>
        {m.myScore}-{m.oppScore}
      </Text>
      {m.friendly ? (
        <Text style={[st.delta, st.friendly]}>Friend</Text>
      ) : (
        <Text style={[st.delta, delta > 0 && { color: C.green }, delta < 0 && { color: C.red }]}>{delta > 0 ? `+${delta}` : delta < 0 ? `−${-delta}` : "0"}</Text>
      )}
    </View>
  );
}

/** The friend's-code box: type or paste the 6 characters (or the whole invite link), then Join. */
function JoinForm({ disabled = false, onJoin, tone }: { disabled?: boolean; onJoin: (code: string) => void; tone: "cream" | "dark" }) {
  const [code, setCode] = useState("");
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const ok = !disabled && clean.length === 6;
  const submit = () => {
    if (ok) onJoin(clean);
  };
  const cream = tone === "cream";
  return (
    <View style={st.join}>
      <TextInput
        value={code}
        // a pasted invite link works too: keep only the code after join=
        onChangeText={(t) => setCode(t.replace(/^.*join=/i, ""))}
        placeholder="Friend's code"
        placeholderTextColor={cream ? C.creamMuted : C.pencil}
        accessibilityLabel="Friend's invite code"
        maxLength={80}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        returnKeyType="go"
        onSubmitEditing={submit}
        style={[st.input, cream ? st.inputCream : st.inputDark]}
      />
      <Btn title="Join" kind={cream ? "cream" : "raised"} disabled={!ok} onPress={submit} />
    </View>
  );
}

/** Your open invite: the code, Share, and the wait for your friend. */
function InviteCard({ arena, now }: { arena: ArenaApi; now: number }) {
  const inv = arena.invite;
  const link = inv ? `${SITE_BASE}/arena?join=${inv.code}` : "";
  const left = inv ? Math.max(0, inv.expiresAt - now) : 0;
  async function share() {
    if (!inv) return;
    try {
      await Share.share({ title: "PeakChess", message: `Play me on PeakChess. Code ${inv.code}\n${link}` });
    } catch {
      /* cancelled */
    }
  }
  return (
    <View style={st.center}>
      <Pulse icon="people" calm />
      <Text style={st.h2}>{inv ? "Waiting for your friend" : "Making your invite"}</Text>
      {inv ? (
        <>
          <Text style={st.muted}>Send them this link or the code. {inv.mode === "puzzle" ? "Puzzle" : "Position"} match, not rated.</Text>
          <View style={st.code} accessibilityLabel={`Invite code ${inv.code.split("").join(" ")}`}>
            <Text style={st.codeText} selectable>
              {inv.code}
            </Text>
          </View>
          <Text style={st.url} numberOfLines={1} selectable>
            {link.replace(/^https?:\/\//, "")}
          </Text>
          <Btn title="Share" icon="send" kind="primary" onPress={share} style={st.centerBtn} />
          <Text style={st.wait}>Code works for {formatClock(left)}</Text>
        </>
      ) : (
        <Text style={st.muted}>One moment.</Text>
      )}
      <View style={st.inviteJoin}>
        <Text style={[st.small, { textAlign: "center" }]}>Got a code from a friend instead?</Text>
        <JoinForm
          tone="dark"
          onJoin={(code) => {
            // drop our own invite first, then join theirs
            arena.cancelInvite();
            arena.joinInvite(code);
          }}
        />
      </View>
      <Btn title="Cancel invite" icon="close" kind="ghost" onPress={() => arena.cancelInvite()} style={st.centerBtn} />
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.hall },
  content: { padding: PAD, paddingBottom: 24, gap: 14 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { fontFamily: F.display, color: C.chalk, fontSize: 26, letterSpacing: -0.6, lineHeight: 31 },
  lead: { color: C.pencil, fontSize: 13, lineHeight: 17 },
  card: { padding: 16, gap: 12 },
  center: { alignItems: "center", gap: 10, paddingVertical: 8 },
  centerBtn: { marginTop: 6, minWidth: 150 },
  h2: { fontFamily: F.displayBold, color: C.chalk, fontSize: 20, textAlign: "center", lineHeight: 24 },
  muted: { color: C.pencil, fontSize: 14.5, lineHeight: 20, textAlign: "center" },
  small: { color: C.pencil, fontSize: 13, lineHeight: 18 },
  tiny: { color: C.pencil, fontSize: 12 },
  link: { color: C.chalk, textDecorationLine: "underline", fontWeight: "700" },
  wait: { color: C.pencil, fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  hint: { color: C.pencil, fontSize: 13.5, textAlign: "center" },
  facts: { gap: 8 },
  fact: { flexDirection: "row", alignItems: "center", gap: 10 },
  factText: { flex: 1, color: C.chalk2, fontSize: 14, lineHeight: 19 },
  friendTitle: { fontFamily: F.displayBold, color: C.ink, fontSize: 20 },
  friendSub: { color: C.creamMuted, fontSize: 14, marginTop: 2, lineHeight: 19 },
  join: { flexDirection: "row", gap: 8, alignSelf: "stretch" },
  input: { flex: 1, minWidth: 0, height: 46, borderRadius: R.ctl, borderWidth: 1, paddingHorizontal: 14, fontSize: 16, fontWeight: "700", letterSpacing: 2 },
  inputCream: { backgroundColor: C.chalk, borderColor: C.chalk2, color: C.ink },
  inputDark: { backgroundColor: C.inset, borderColor: C.rule, color: C.chalk },
  code: { borderRadius: R.ctl, backgroundColor: C.inset, paddingVertical: 8, paddingLeft: 24, paddingRight: 16, marginTop: 4 },
  codeText: { fontFamily: F.display, color: C.chalk, fontSize: 34, letterSpacing: 7, fontVariant: ["tabular-nums"] },
  url: { color: C.pencil, fontSize: 13, maxWidth: "100%" },
  inviteJoin: { alignSelf: "stretch", gap: 8, marginTop: 6, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.rule },
  ploCard: { flexDirection: "row", alignItems: "center", gap: 14 },
  ploLabel: { color: C.pencil, fontSize: 12, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase" },
  ploNum: { fontFamily: F.display, color: C.chalk, fontSize: 32, letterSpacing: -0.8, fontVariant: ["tabular-nums"] },
  stat: { alignItems: "center", minWidth: 40, gap: 2 },
  statNum: { fontFamily: F.display, color: C.chalk, fontSize: 20, fontVariant: ["tabular-nums"] },
  statLabel: { color: C.pencil, fontSize: 11.5, fontWeight: "700" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52 },
  rowRule: { borderTopWidth: 1, borderTopColor: C.rule },
  result: { width: 40, color: C.pencil, fontSize: 13, fontWeight: "800" },
  opp: { color: C.chalk, fontWeight: "700", fontSize: 14.5 },
  oppMeta: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 1 },
  score: { width: 44, textAlign: "center", color: C.chalk2, fontWeight: "700", fontVariant: ["tabular-nums"] },
  delta: { width: 44, textAlign: "right", color: C.pencil, fontWeight: "800", fontVariant: ["tabular-nums"] },
  friendly: { fontSize: 12 },
});
