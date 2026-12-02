// Settings (the website's SettingsPage, phone layout): your name and account, linked Chess.com and
// Lichess usernames, the board's look, sound and motion. Sections are a sideways row of tabs on top.
// Linked accounts and settings are kept on this phone and, when signed in, on the account too
// (lib/cloudPrefs.ts does that by itself).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, PanResponder, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Chess, type Square } from "chess.js";
import { useAuth } from "../lib/auth";
import { checkPlayer, ImportError, setLinked, SITE_LABEL, useLinked, type GameSite } from "../lib/gameImport";
import { BOARD_THEMES, resetSettings, updateSettings, useSettings, type BoardTheme } from "../lib/settings";
import { playMoveSound, sounds } from "../lib/sound";
import { Icon, type IconName } from "../components/Icon";
import { Avatar } from "../components/Players";
import { Board } from "../components/Board";
import { BrandGlow, Btn, PloChip, Screen, Seg, TopBar, ui } from "../components/ui";
import { C, F } from "../theme";
import type { StackScreen } from "../nav";
import { SITE_COLOR, TabRow, Toggle, acct } from "./account/common";
import { NameEditor } from "./account/NameEditor";

type Tab = "profile" | "accounts" | "board" | "sound" | "appearance";
const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: "profile", label: "Profile", icon: "user" },
  { key: "accounts", label: "Linked accounts", icon: "people" },
  { key: "board", label: "Board", icon: "columns" },
  { key: "sound", label: "Sound", icon: "soundOn" },
  { key: "appearance", label: "Appearance", icon: "sparkles" },
];

export function SettingsScreen({ route }: StackScreen<"Settings">) {
  const [tab, setTab] = useState<Tab>(route.params?.tab ?? "profile");
  const wanted = route.params?.tab;
  useEffect(() => {
    if (wanted) setTab(wanted);
  }, [wanted]);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.hall }} behavior="padding">
      <Screen edges="both" header={<TopBar title="Settings" />} contentStyle={{ gap: 12, paddingTop: 4 }}>
        <TabRow tabs={TABS} value={tab} onChange={setTab} tone="table" />
        <View style={st.panel} key={tab}>
          {tab === "profile" && <ProfileTab />}
          {tab === "accounts" && <AccountsTab />}
          {tab === "board" && <BoardTab />}
          {tab === "sound" && <SoundTab />}
          {tab === "appearance" && <AppearanceTab />}
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

function PanelHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View style={st.head}>
      <Text style={st.headTitle}>{title}</Text>
      {children ? <Text style={st.headText}>{children}</Text> : null}
    </View>
  );
}

function SetCard({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[st.card, style]}>{children}</View>;
}

/** One setting: words on the left, the control on the right (or under them with `stack`). */
function Row({ title, text, children, first, stack }: { title: string; text?: string; children: ReactNode; first?: boolean; stack?: boolean }) {
  return (
    <View style={[st.row, !first && st.rowRule, stack && st.rowStack]}>
      <View style={st.rowText}>
        <Text style={acct.strong}>{title}</Text>
        {text ? <Text style={acct.small}>{text}</Text> : null}
      </View>
      <View style={stack ? null : { flexShrink: 0 }}>{children}</View>
    </View>
  );
}

/* ------------------------------------------------------------------ profile */

function ProfileTab() {
  const { user, profile, loading, available, isGuest, setName, signOut } = useAuth();
  const nav = useNavigation();
  const [busy, setBusy] = useState(false);
  const guest = isGuest || !user;
  if (!available && !profile) return <PanelHead title="Profile">Accounts are offline right now. You can still play as a guest.</PanelHead>;
  if (loading || !profile) return <PanelHead title="Profile">Loading your profile...</PanelHead>;
  return (
    <>
      <PanelHead title="Profile">{guest ? "You're playing as a guest." : "Your name is what other players see in matches and on the leaderboard."}</PanelHead>
      <SetCard style={st.profile}>
        <Avatar name={profile.name} guest={guest} size={48} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <NameEditor name={profile.name} guest={guest} onSave={setName} size={19} />
          <Text style={acct.small} numberOfLines={1}>
            {guest ? "Guest" : (user?.email ?? "Signed in")}
          </Text>
        </View>
        <PloChip plo={profile.plo} />
      </SetCard>
      {guest && (
        <View style={st.guest}>
          <BrandGlow />
          <View style={{ gap: 3 }}>
            <Text style={st.guestTitle}>Save your progress</Text>
            <Text style={st.guestText}>Your PLO, run bests and lessons are kept on this phone only. Create a free account to keep them everywhere and get on the leaderboard.</Text>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Btn title="Sign up" kind="primary" flex onPress={() => nav.navigate("SignIn", { mode: "signup" })} />
            <Btn title="Log in" flex onPress={() => nav.navigate("SignIn", { mode: "signin" })} />
          </View>
        </View>
      )}
      <SetCard>
        <Row first title="Your profile page" text="Rating, results and recent matches.">
          <Btn title="Open" small onPress={() => nav.navigate("Profile", {})} />
        </Row>
        {!guest && (
          <Row title="Sign out" text="You can sign back in any time.">
            <Btn
              title="Sign out"
              icon="signOut"
              small
              busy={busy}
              onPress={async () => {
                setBusy(true);
                try {
                  await signOut();
                  nav.goBack();
                } catch {
                  setBusy(false);
                }
              }}
            />
          </Row>
        )}
      </SetCard>
    </>
  );
}

/* ------------------------------------------------------------------ linked accounts */

function AccountsTab() {
  const { isGuest, user } = useAuth();
  return (
    <>
      <PanelHead title="Linked accounts">
        Your public games from these sites show up on your profile. PeakChess only reads them: no password needed.{" "}
        {!isGuest && user ? "Saved to your account, so they follow you to every device." : "Saved on this phone."}
      </PanelHead>
      <SiteCard site="chesscom" />
      <SiteCard site="lichess" />
    </>
  );
}

function SiteCard({ site }: { site: GameSite }) {
  const linked = useLinked();
  const nav = useNavigation();
  const name = linked[site];
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const label = SITE_LABEL[site];
  const col = SITE_COLOR[site];

  async function connect() {
    if (!value.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      setLinked(site, await checkPlayer(site, value));
      setValue("");
    } catch (err) {
      setError(err instanceof ImportError ? err.message : `Couldn't check that name (${String(err)}).`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SetCard style={st.site}>
      <View style={st.siteHead}>
        <View style={[st.siteDot, { borderColor: col }, name ? { backgroundColor: col } : null]} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[acct.strong, { fontSize: 16 }]}>{label}</Text>
          <Text style={acct.small} numberOfLines={1}>
            {name ? (
              <>
                Connected as <Text style={{ color: C.chalk, fontWeight: "700" }}>{name}</Text>
              </>
            ) : (
              "Not connected"
            )}
          </Text>
        </View>
      </View>
      {name ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Btn title="My games" kind="primary" small flex onPress={() => nav.navigate("Profile", { tab: site })} />
          <Btn title="Disconnect" small flex onPress={() => setLinked(site, null)} />
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <TextInput
            style={[ui.input, { height: 46, fontSize: 15 }]}
            value={value}
            onChangeText={setValue}
            placeholder={`Your ${label} username`}
            placeholderTextColor={C.disabledText}
            accessibilityLabel={`Your ${label} username`}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            maxLength={30}
            returnKeyType="go"
            onSubmitEditing={connect}
          />
          <Btn title={busy ? "Checking..." : "Connect"} onPress={connect} disabled={!value.trim() || busy} />
        </View>
      )}
      {error ? <Text style={acct.error}>{error}</Text> : null}
    </SetCard>
  );
}

/* ------------------------------------------------------------------ board */

const PREVIEW_FEN = "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4";
const PREVIEW_LAST: [string, string] = ["d1", "h5"];

function BoardTab() {
  const s = useSettings();
  // a real little board: try moves on it to see the dots, the highlight and the animation
  const [fen, setFen] = useState(PREVIEW_FEN);
  const [last, setLast] = useState<[string, string]>(PREVIEW_LAST);
  function onMove(from: Square, to: Square): boolean {
    try {
      const g = new Chess(fen);
      const m = g.move({ from, to, promotion: "q" });
      setFen(g.isGameOver() ? PREVIEW_FEN : g.fen());
      setLast(g.isGameOver() ? PREVIEW_LAST : [from, to]);
      playMoveSound(m.san);
      return true;
    } catch {
      return false;
    }
  }
  return (
    <>
      <PanelHead title="Board">How the board looks and moves on every screen.</PanelHead>
      <SetCard style={st.boardCard}>
        <View style={st.preview}>
          <Board fen={fen} size={208} lastMove={last} movable="both" onMove={onMove} />
        </View>
        <Text style={[acct.tiny, { textAlign: "center" }]}>Try a move on the board.</Text>
        <View style={st.themes} accessibilityRole="radiogroup" accessibilityLabel="Board colours">
          {(Object.keys(BOARD_THEMES) as BoardTheme[]).map((k) => {
            const t = BOARD_THEMES[k];
            const on = s.board === k;
            return (
              <Pressable
                key={k}
                onPress={() => updateSettings({ board: k })}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t.name}
                style={[st.theme, on && st.themeOn]}
              >
                <Swatch light={t.light} dark={t.dark} />
                <Text style={[st.themeText, on && { color: C.chalk }]} numberOfLines={1}>
                  {t.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </SetCard>
      <SetCard>
        <Row first title="Coordinates" text="Letters and numbers on the board's edge.">
          <Toggle value={s.coordinates} onChange={(v) => updateSettings({ coordinates: v })} label="Coordinates" />
        </Row>
        <Row title="Move dots" text="Show where a picked-up piece can go.">
          <Toggle value={s.moveDots} onChange={(v) => updateSettings({ moveDots: v })} label="Move dots" />
        </Row>
        <Row title="Highlight the last move" text="Colour the squares the last move went from and to.">
          <Toggle value={s.lastMove} onChange={(v) => updateSettings({ lastMove: v })} label="Highlight the last move" />
        </Row>
        <Row title="Show the best move" text="In game review, always show the engine's best move.">
          <Toggle value={s.showBest} onChange={(v) => updateSettings({ showBest: v })} label="Show the best move" />
        </Row>
        <Row title="Piece animation" stack>
          <Seg
            tone="dark"
            value={s.animation}
            options={[
              { key: "normal", label: "Normal" },
              { key: "fast", label: "Fast" },
              { key: "off", label: "Off" },
            ]}
            onChange={(v) => updateSettings({ animation: v })}
          />
        </Row>
      </SetCard>
    </>
  );
}

/** Four by four squares in the theme's two colours. */
function Swatch({ light, dark }: { light: string; dark: string }) {
  return (
    <View style={st.swatch}>
      {Array.from({ length: 16 }, (_, i) => (
        <View key={i} style={{ width: 9, height: 9, backgroundColor: (Math.floor(i / 4) + (i % 4)) % 2 ? dark : light }} />
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ sound */

function SoundTab() {
  const s = useSettings();
  const [shown, setShown] = useState<number | null>(null); // while dragging
  const pct = Math.round((shown ?? s.volume) * 100);
  const off = s.volume <= 0;
  return (
    <>
      <PanelHead title="Sound">Move sounds, right and wrong answers, and match alerts.</PanelHead>
      <SetCard>
        <Row first title="Volume" text={pct === 0 ? "Off" : `${pct}%`} stack>
          <Slider
            value={s.volume}
            onChange={setShown}
            onDone={(v) => {
              setShown(null);
              updateSettings({ volume: v });
              if (v > 0) sounds.move();
            }}
          />
        </Row>
        <Row title="Try it" text="A move, a capture and a solved puzzle.">
          <Btn
            title="Play"
            icon="soundOn"
            small
            disabled={off}
            onPress={() => {
              playMoveSound("e4");
              setTimeout(() => playMoveSound("exd5"), 350);
              setTimeout(() => sounds.success(), 800);
            }}
          />
        </Row>
      </SetCard>
    </>
  );
}

const STEP = 0.05;
const snap = (v: number) => Math.min(1, Math.max(0, Math.round(v / STEP) * STEP));

/** A volume slider, 0 to 100% in steps of 5. `onChange` while dragging, `onDone` on release. */
function Slider({ value, onChange, onDone }: { value: number; onChange: (v: number) => void; onDone: (v: number) => void }) {
  const box = useRef({ x: 0, w: 1 });
  const [drag, setDrag] = useState<number | null>(null);
  const cur = useRef(value);
  const cbs = useRef({ onChange, onDone });
  cbs.current = { onChange, onDone };

  const at = (pageX: number) => snap((pageX - box.current.x) / box.current.w);

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        // where the track starts on screen, from this touch (the screen may have slid in since layout)
        box.current.x = e.nativeEvent.pageX - e.nativeEvent.locationX;
        const v = at(e.nativeEvent.pageX);
        cur.current = v;
        setDrag(v);
        cbs.current.onChange(v);
      },
      onPanResponderMove: (_e, g) => {
        const v = at(g.moveX);
        if (v === cur.current) return;
        cur.current = v;
        setDrag(v);
        cbs.current.onChange(v);
      },
      onPanResponderRelease: () => {
        setDrag(null);
        cbs.current.onDone(cur.current);
      },
      onPanResponderTerminate: () => {
        setDrag(null);
        cbs.current.onDone(cur.current);
      },
    }),
  ).current;

  const v = drag ?? value;
  const nudge = (d: number) => onDone(snap(value + d));
  return (
    <View
      onLayout={(e) => (box.current.w = Math.max(1, e.nativeEvent.layout.width))}
      style={st.slider}
      {...responder.panHandlers}
      accessibilityRole="adjustable"
      accessibilityLabel="Volume"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === "increment" ? STEP * 2 : -STEP * 2)}
    >
      <View style={st.sliderTrack} pointerEvents="none">
        <View style={[st.sliderFill, { width: `${v * 100}%` }]} />
      </View>
      <View pointerEvents="none" style={[st.sliderThumb, { left: `${v * 100}%` }, drag !== null && st.sliderThumbOn]} />
    </View>
  );
}

/* ------------------------------------------------------------------ appearance */

function AppearanceTab() {
  const s = useSettings();
  return (
    <>
      <PanelHead title="Appearance">How PeakChess moves around you.</PanelHead>
      <SetCard>
        <Row first title="Motion" text={s.motion === "reduced" ? "No floating, sliding or counting up." : "Cards spring, the coach floats, numbers count up."} stack>
          <Seg
            tone="dark"
            value={s.motion}
            options={[
              { key: "full", label: "Full" },
              { key: "reduced", label: "Reduced" },
            ]}
            onChange={(v) => updateSettings({ motion: v })}
          />
        </Row>
      </SetCard>
      <SetCard>
        <Row first title="Reset settings" text="Board, sound and motion back to how they started. Linked accounts stay.">
          <Btn title="Reset" icon="restart" small onPress={resetSettings} />
        </Row>
      </SetCard>
    </>
  );
}

const THUMB = 22;

const st = StyleSheet.create({
  panel: { gap: 12, paddingTop: 18, paddingBottom: 18, paddingHorizontal: 14, borderRadius: 22, backgroundColor: C.table },
  head: { gap: 6, marginBottom: 4 },
  headTitle: { fontFamily: F.displayBold, color: C.chalk, fontSize: 21, letterSpacing: -0.4 },
  headText: { color: C.chalk2, fontSize: 14.5, lineHeight: 21 },
  card: { paddingVertical: 4, paddingHorizontal: 14, borderRadius: 16, backgroundColor: C.hover },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 10 },
  rowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.rule },
  rowStack: { flexDirection: "column", alignItems: "stretch", gap: 10 },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  profile: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  guest: { gap: 14, padding: 16, borderRadius: 16, overflow: "hidden", backgroundColor: C.brand },
  guestTitle: { fontFamily: F.display, color: "#fff", fontSize: 17 },
  guestText: { color: C.brandMuted, fontSize: 13.5, lineHeight: 19 },
  site: { gap: 14, padding: 16 },
  siteHead: { flexDirection: "row", alignItems: "center", gap: 14 },
  siteDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  boardCard: { gap: 12, padding: 14 },
  preview: { alignSelf: "center", borderRadius: 8, overflow: "hidden" },
  themes: { flexDirection: "row", gap: 6 },
  theme: { flex: 1, minWidth: 0, alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: 2, borderRadius: 14, borderWidth: 2, borderColor: "transparent", backgroundColor: "rgba(0,0,0,0.2)" },
  themeOn: { borderColor: C.green },
  themeText: { color: C.chalk2, fontSize: 12, fontWeight: "700" },
  swatch: { width: 36, height: 36, borderRadius: 8, overflow: "hidden", flexDirection: "row", flexWrap: "wrap" },
  slider: { height: 40, justifyContent: "center", marginHorizontal: THUMB / 2 },
  sliderTrack: { height: 6, borderRadius: 3, backgroundColor: C.inset, overflow: "hidden" },
  sliderFill: { height: 6, backgroundColor: C.green },
  sliderThumb: {
    position: "absolute",
    top: (40 - THUMB) / 2,
    width: THUMB,
    height: THUMB,
    marginLeft: -THUMB / 2,
    borderRadius: THUMB / 2,
    backgroundColor: C.chalk,
    borderWidth: 3,
    borderColor: C.green,
  },
  sliderThumbOn: { transform: [{ scale: 1.15 }] },
});
