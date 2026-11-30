// Players: the round avatar, a leaderboard row and its loading bars (website: UserMenu.tsx Avatar,
// LeaderboardPage.tsx LeaderLine), plus the hooks Home and the Leaderboard share.
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { useAuth } from "../lib/auth";
import { getLeaderboard, getLocalRunBest, type Profile, type RunType } from "../lib/profiles";
import { C, R } from "../theme";
import { Icon } from "./Icon";
import { Skeleton } from "./ui";

export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/[\s_]+/).filter(Boolean);
  if (!words.length) return "?";
  const first = words[0][0] ?? "";
  const second = words.length > 1 ? (words[1][0] ?? "") : "";
  return (first + second).toUpperCase();
}

/** Round avatar with the player's initials. Guests get a person icon instead. */
export function Avatar({ name, guest, size = 32 }: { name?: string | null; guest?: boolean; size?: number }) {
  return (
    <View style={[st.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      {guest || !name ? <Icon name="user" size={Math.round(size * 0.55)} color={C.pencil} /> : <Text style={[st.initials, { fontSize: Math.round(size * 0.4) }]}>{initialsOf(name)}</Text>}
    </View>
  );
}

export type Load<T> = { state: "loading" } | { state: "ready"; data: T } | { state: "offline" };

/** Loads the top `limit` players; `retry` loads again. */
export function useLeaderboard(limit: number) {
  const { available } = useAuth();
  const [load, setLoad] = useState<Load<Profile[]>>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!available) {
      setLoad({ state: "offline" });
      return;
    }
    let live = true;
    setLoad({ state: "loading" });
    Promise.resolve()
      .then(() => getLeaderboard(limit))
      .then((rows) => live && setLoad({ state: "ready", data: rows }))
      .catch(() => live && setLoad({ state: "offline" }));
    return () => {
      live = false;
    };
  }, [limit, attempt, available]);
  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  return { load, retry };
}

/** Best result of each run type: the account's, or this phone's while accounts are offline. */
export function useRunBests(): Record<RunType, number> {
  const { profile } = useAuth();
  if (profile) return { puzzle: profile.bestRun?.puzzle ?? 0, position: profile.bestRun?.position ?? 0 };
  return { puzzle: getLocalRunBest("puzzle"), position: getLocalRunBest("position") };
}

/** One leaderboard row: rank, avatar and name (opens the profile), PLO, and games unless compact. */
export function LeaderLine({ row, rank, me, compact, first }: { row: Profile; rank: number; me?: boolean; compact?: boolean; first?: boolean }) {
  const nav = useNavigation();
  return (
    <Pressable
      onPress={() => row.uid && nav.navigate("Profile", { uid: row.uid })}
      style={({ pressed }) => [st.row, !first && !me && st.rule, me && st.me, pressed && { backgroundColor: C.hover }]}
      accessibilityRole="button"
      accessibilityLabel={`${rank}. ${row.name}, PLO ${Math.round(row.plo)}`}
    >
      <Text style={[st.rank, rank <= 3 && st.rankTop]}>{rank}</Text>
      <View style={st.player}>
        <Avatar name={row.name} size={compact ? 26 : 30} />
        <Text style={st.name} numberOfLines={1}>
          {row.name}
        </Text>
        {me && (
          <View style={st.you}>
            <Text style={st.youText}>You</Text>
          </View>
        )}
      </View>
      <Text style={st.plo}>{Math.round(row.plo)}</Text>
      {!compact && <Text style={st.games}>{row.games}</Text>}
    </Pressable>
  );
}

/** Header row for the full leaderboard. */
export function LeaderHead() {
  return (
    <View style={[st.row, { minHeight: 32 }]}>
      <Text style={[st.head, { width: 34, textAlign: "center" }]}>#</Text>
      <Text style={[st.head, { flex: 1 }]}>Player</Text>
      <Text style={[st.head, { width: 60, textAlign: "right" }]}>PLO</Text>
      <Text style={[st.head, { width: 52, textAlign: "right" }]}>Games</Text>
    </View>
  );
}

export function LeaderSkeleton({ rows }: { rows: number }) {
  return (
    <View style={{ gap: 8, padding: 4 }} accessibilityLabel="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={30} />
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  avatar: { backgroundColor: C.raised, alignItems: "center", justifyContent: "center" },
  initials: { color: C.chalk, fontWeight: "800", letterSpacing: 0.3 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 46, paddingHorizontal: 8, borderRadius: R.ctl },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.rule, borderRadius: 0 },
  me: { backgroundColor: C.greenWash, borderLeftWidth: 3, borderLeftColor: C.green },
  rank: { width: 34, textAlign: "center", color: C.pencil, fontWeight: "700", fontVariant: ["tabular-nums"] },
  rankTop: { color: C.chalk, fontWeight: "800" },
  player: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0 },
  name: { flexShrink: 1, color: C.chalk, fontWeight: "600", fontSize: 15 },
  you: { backgroundColor: C.green, borderRadius: R.mark, paddingHorizontal: 6, paddingVertical: 1 },
  youText: { color: C.ink, fontSize: 11, fontWeight: "800" },
  plo: { width: 60, textAlign: "right", color: C.chalk, fontWeight: "800", fontVariant: ["tabular-nums"] },
  games: { width: 52, textAlign: "right", color: C.pencil, fontVariant: ["tabular-nums"] },
  head: { color: C.pencil, fontSize: 12, fontWeight: "700", letterSpacing: 0.7, textTransform: "uppercase" },
});
