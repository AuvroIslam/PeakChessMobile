// Games from the player's linked Chess.com / Lichess accounts (website: components/ImportedGames.tsx):
//   GameRows     the list of game cards (".rv-game")
//   LinkedGames  the profile's Chess.com and Lichess tabs: the games, or a box to link the account
// Tapping a game opens its review (screens/ReviewScreen.tsx).
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { checkPlayer, fetchRecentGames, ImportError, setLinked, SITE_LABEL, useLinked, type GameSite, type ImportedGame } from "../../lib/gameImport";
import { Icon, type IconName } from "../../components/Icon";
import { Btn, Press, Skeleton, ui } from "../../components/ui";
import { C, F, R } from "../../theme";
import { SITE_COLOR, acct, whenPlayed } from "./common";

const SPEED_ICON: Record<string, IconName> = { bullet: "zap", blitz: "flame", rapid: "timer", classical: "timer", daily: "mail" };
const RESULT_LABEL = { win: "Won", loss: "Lost", draw: "Draw" } as const;

/** The game's page on its site, read from the PGN headers ("Link" on Chess.com, "Site" on Lichess). */
export function gameUrl(g: ImportedGame): string | null {
  const header = (tag: string) => g.pgn.match(new RegExp(`\\[${tag} "([^"]+)"\\]`))?.[1];
  const url = g.site === "chesscom" ? header("Link") : header("Site");
  if (url && /^https:\/\/(www\.)?(chess\.com|lichess\.org)\//.test(url)) return url;
  if (g.site === "lichess" && /^[A-Za-z0-9]{8}$/.test(g.id)) return `https://lichess.org/${g.id}`;
  return null;
}


/** "your game vs Hikaru", for the review's loading card */
export function reviewLabel(g: ImportedGame): string {
  return `your game vs ${(g.mySide === "w" ? g.black : g.white).name}`;
}

export function GameRows({ games, loading = false }: { games: ImportedGame[]; loading?: boolean }) {
  const nav = useNavigation();
  if (loading && !games.length)
    return (
      <View style={st.list} accessibilityLabel="Loading">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} height={74} style={{ borderRadius: 18 }} />
        ))}
      </View>
    );
  return (
    <View style={st.list}>
      {games.map((g) => {
        const opp = g.mySide === "w" ? g.black : g.white;
        return (
          <Press
            key={g.id}
            onPress={() => nav.navigate("Review", { pgn: g.pgn, side: g.mySide, label: reviewLabel(g) })}
            label={`Review: ${RESULT_LABEL[g.result]} vs ${opp.name}`}
            style={st.game}
          >
            <View style={[st.result, g.result === "win" ? st.win : g.result === "loss" ? st.loss : st.draw]}>
              <Text style={[st.resultText, { color: g.result === "win" ? C.green : g.result === "loss" ? C.red : C.chalk2 }]}>{RESULT_LABEL[g.result]}</Text>
            </View>
            <View style={st.main}>
              <View style={st.opp}>
                <Text style={st.oppName} numberOfLines={1}>
                  vs {opp.name}
                </Text>
                {opp.rating ? <Text style={st.elo}>{opp.rating}</Text> : null}
              </View>
              <View style={st.meta}>
                <View style={[st.side, g.mySide === "w" ? st.sideW : st.sideB]} accessibilityLabel={g.mySide === "w" ? "You had White" : "You had Black"} />
                <Icon name={SPEED_ICON[g.speed] ?? "timer"} size={14} color={C.chalk2} />
                <Text style={st.metaText} numberOfLines={1}>
                  {g.speed ? g.speed[0].toUpperCase() + g.speed.slice(1) : ""} · {whenPlayed(g.endedAt)} · {g.moves} moves
                </Text>
              </View>
              {g.opening ? (
                <Text style={st.opening} numberOfLines={1}>
                  {g.opening}
                </Text>
              ) : null}
            </View>
            <Icon name="next" size={18} color={C.pencil} />
          </Press>
        );
      })}
    </View>
  );
}

/** A profile tab for one site: the linked account's recent games (a tap opens one on the site), or
 *  a box to link the account right here. The X on the name unlinks it. */
export function LinkedGames({ site }: { site: GameSite }) {
  const linked = useLinked();
  const name = linked[site];
  const nav = useNavigation();
  const [result, setResult] = useState<{ games: ImportedGame[]; error?: string } | null>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const label = SITE_LABEL[site];

  useEffect(() => {
    if (!name) return;
    let live = true;
    setResult(null);
    fetchRecentGames(site, name)
      .then((games) => live && setResult({ games }))
      .catch((e) => live && setResult({ games: [], error: e instanceof ImportError ? e.message : `Couldn't get the games (${String(e)}).` }));
    return () => {
      live = false;
    };
  }, [site, name]);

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

  if (!name)
    return (
      <View style={st.emptyBox}>
        <View style={st.emptyIcon}>
          <View style={[st.dot, { width: 16, height: 16, backgroundColor: SITE_COLOR[site] }]} />
        </View>
        <Text style={acct.strong}>See your {label} games here</Text>
        <Text style={[acct.small, { textAlign: "center", maxWidth: 320, marginBottom: 6 }]}>
          Type your {label} username. Your recent games show up here. No password needed.
        </Text>
        <View style={st.connect}>
          <TextInput
            style={[ui.input, st.input]}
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
          <Btn title={busy ? "Checking..." : "Connect"} kind="primary" onPress={connect} disabled={!value.trim() || busy} />
        </View>
        {error ? <Text style={[acct.error, { textAlign: "center" }]}>{error}</Text> : null}
      </View>
    );

  return (
    <View style={{ gap: 10 }}>
      <View style={st.linkedRow}>
        <View style={st.chip}>
          <View style={[st.dot, { backgroundColor: SITE_COLOR[site] }]} />
          <Text style={st.chipText} numberOfLines={1}>
            {name}
          </Text>
          <Pressable onPress={() => setLinked(site, null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Unlink ${label} account ${name}`} style={st.unlink}>
            <Icon name="close" size={14} color={C.pencil} />
          </Pressable>
        </View>
        <Pressable onPress={() => nav.navigate("Settings", { tab: "accounts" })} hitSlop={10} accessibilityRole="link">
          <Text style={st.manage}>Settings</Text>
        </Pressable>
      </View>
      {result?.error ? <Text style={acct.error}>{result.error}</Text> : null}
      {result && !result.games.length && !result.error ? <Text style={acct.small}>No finished {label} games yet.</Text> : null}
      <GameRows games={result?.games ?? []} loading={!result} />
    </View>
  );
}

const st = StyleSheet.create({
  list: { gap: 10 },
  game: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 18, backgroundColor: C.raised },
  result: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  win: { backgroundColor: "rgba(129, 182, 76, 0.16)" },
  loss: { backgroundColor: "rgba(255, 90, 71, 0.15)" },
  draw: { backgroundColor: C.hover },
  resultText: { fontFamily: F.display, fontSize: 13 },
  main: { flex: 1, minWidth: 0, gap: 3 },
  opp: { flexDirection: "row", alignItems: "baseline", gap: 7, minWidth: 0 },
  oppName: { flexShrink: 1, color: C.chalk, fontWeight: "700", fontSize: 15.5 },
  elo: { color: C.pencil, fontSize: 13, fontWeight: "600" },
  meta: { flexDirection: "row", alignItems: "center", gap: 6, minWidth: 0 },
  metaText: { flexShrink: 1, color: C.chalk2, fontSize: 13 },
  side: { width: 10, height: 10, borderRadius: 5 },
  sideW: { backgroundColor: C.chalk },
  sideB: { backgroundColor: C.ink, borderWidth: 1, borderColor: C.pencil },
  opening: { color: C.pencil, fontSize: 12.5 },
  emptyBox: { alignItems: "center", gap: 8, paddingVertical: 22, paddingHorizontal: 4 },
  emptyIcon: { width: 54, height: 54, borderRadius: 16, backgroundColor: C.greenWash, alignItems: "center", justifyContent: "center" },
  dot: { width: 9, height: 9, borderRadius: 8 },
  connect: { alignSelf: "stretch", gap: 8 },
  input: { height: 46, fontSize: 15 },
  linkedRow: { flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, height: 32, paddingLeft: 10, paddingRight: 4, borderRadius: 9, backgroundColor: C.raised, maxWidth: "80%" },
  chipText: { flexShrink: 1, color: C.chalk, fontSize: 13.5, fontWeight: "700" },
  unlink: { width: 24, height: 24, borderRadius: R.mark, alignItems: "center", justifyContent: "center" },
  manage: { color: C.pencil, fontSize: 13.5, fontWeight: "700", textDecorationLine: "underline" },
});
