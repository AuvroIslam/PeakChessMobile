// The profile's Puzzles tab: your recent puzzles and positions from runs and ranked matches
// (website: lib/history.ts getHistory + components/HistoryList.tsx). Read only: entries live at
// users/{uid}/history (owner-only), with this phone's copy ("chessmove.history") as the fallback.
// The app has no history review screen yet, so the rows don't open anything.
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { collection, getDocs, limit as qlimit, orderBy, query } from "firebase/firestore";
import { auth, db, firebaseOnline, withTimeout } from "../../lib/firebase";
import { Icon } from "../../components/Icon";
import { Skeleton } from "../../components/ui";
import { C } from "../../theme";
import { acct, timeAgo } from "./common";

interface HistoryEntry {
  id?: string;
  kind: "puzzle" | "position";
  source: "run" | "match";
  at: number;
  correct: boolean;
  rating: number;
}

const LOCAL_KEY = "chessmove.history";

function readLocal(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    const list = raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** Most recent first. Falls back to this phone's copy when Firestore can't be read. */
async function getHistory(uid: string, max = 30): Promise<HistoryEntry[]> {
  if (firebaseOnline()) {
    try {
      const snap = await withTimeout(getDocs(query(collection(db, "users", uid, "history"), orderBy("at", "desc"), qlimit(max))), 8000, "history");
      if (!snap.empty) return snap.docs.map((d) => ({ ...(d.data() as HistoryEntry), id: d.id }));
    } catch {
      /* fall through to the local copy */
    }
  }
  return uid === auth.currentUser?.uid || !firebaseOnline() ? readLocal().slice(0, max) : [];
}

export function HistoryList({ uid }: { uid: string }) {
  const [items, setItems] = useState<HistoryEntry[] | null>(null);
  useEffect(() => {
    let alive = true;
    setItems(null);
    getHistory(uid, 40).then((h) => alive && setItems(h));
    return () => {
      alive = false;
    };
  }, [uid]);

  if (items === null)
    return (
      <View style={{ gap: 8 }} accessibilityLabel="Loading">
        <Skeleton height={30} />
        <Skeleton height={30} />
        <Skeleton height={30} />
      </View>
    );
  if (items.length === 0) return <Text style={acct.small}>Nothing yet. Every puzzle and position you play in a run or a match shows up here.</Text>;
  return (
    <View>
      {items.map((h, i) => (
        <View key={h.id ?? `${h.at}-${i}`} style={[st.row, i > 0 && st.rule]}>
          <View style={[st.mark, { backgroundColor: h.correct ? C.greenWash : "rgba(255, 90, 71, 0.14)" }]} accessibilityLabel={h.correct ? "Solved" : "Missed"}>
            <Icon name={h.correct ? "correct" : "wrong"} size={15} color={h.correct ? C.green : C.red} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.what} numberOfLines={1}>
              {h.kind === "puzzle" ? "Puzzle" : "Which is better"}
            </Text>
            <View style={st.meta}>
              <Icon name={h.source === "match" ? "swords" : "target"} size={12} color={C.pencil} />
              <Text style={acct.tiny} numberOfLines={1}>
                {h.source === "match" ? "Ranked match" : h.kind === "puzzle" ? "Puzzle Run" : "Position Run"}
                {typeof h.at === "number" ? ` · ${timeAgo(h.at)}` : ""}
              </Text>
            </View>
          </View>
          {h.rating > 0 ? <Text style={[acct.small, acct.num]}>{Math.round(h.rating)}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 6 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.rule },
  mark: { width: 28, height: 28, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  what: { color: C.chalk, fontWeight: "700", fontSize: 15 },
  meta: { flexDirection: "row", alignItems: "center", gap: 4 },
});
