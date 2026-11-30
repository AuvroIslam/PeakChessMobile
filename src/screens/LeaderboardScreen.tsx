// Ranks tab (the website's LeaderboardPage, phone layout): the top 100 by PLO with the top three on a
// podium, your place, a sign-in box for guests, and pull to refresh.
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { useAuth } from "../lib/auth";
import { getRank, type Profile } from "../lib/profiles";
import { useSettings } from "../lib/settings";
import { Icon } from "../components/Icon";
import { Avatar, LeaderHead, LeaderLine, LeaderSkeleton, useLeaderboard } from "../components/Players";
import { Btn, Screen } from "../components/ui";
import { C, F, PAD, R } from "../theme";
import type { TabScreen } from "../nav";
import { AcctEmpty, acct } from "./account/common";

export function LeaderboardScreen({ navigation }: TabScreen<"Ranks">) {
  const { user, profile, isGuest, available } = useAuth();
  const { load, retry } = useLeaderboard(100);
  const [pulling, setPulling] = useState(false);
  const myUid = user?.uid;
  // keep the last list on screen while a pull to refresh loads the new one
  const lastRows = useRef<Profile[]>([]);
  if (load.state === "ready") lastRows.current = load.data;
  const rows = load.state === "ready" ? load.data : pulling ? lastRows.current : [];
  const myIndex = myUid ? rows.findIndex((r) => r.uid === myUid) : -1;
  const ranked = !isGuest && !!profile;

  // not in the top 100: ask how many registered players are above
  const [farRank, setFarRank] = useState<number | null>(null);
  const plo = profile?.plo;
  useEffect(() => {
    setFarRank(null);
    if (!ranked || load.state !== "ready" || myIndex >= 0 || typeof plo !== "number") return;
    let live = true;
    getRank(plo)
      .then((n) => live && setFarRank(n))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [ranked, load.state, myIndex, plo]);

  // every load answer is a new object, so an "offline" right after "offline" still ends the pull
  useEffect(() => {
    if (load.state !== "loading") setPulling(false);
  }, [load]);

  const place = myIndex >= 0 ? myIndex + 1 : farRank;

  const header = (
    <View style={{ gap: 12, marginBottom: 12 }}>
      <View style={st.head}>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text style={acct.title}>Leaderboard</Text>
          <Text style={acct.lead}>The top 100 players by PLO. Win ranked matches to climb.</Text>
        </View>
        {ranked && load.state === "ready" && (
          <View style={st.mine} accessibilityLabel={place ? `You are number ${place}` : `Your PLO is ${Math.round(profile.plo)}`}>
            <Text style={st.mineLabel}>{place ? "You are" : "Your PLO"}</Text>
            <Text style={st.mineNum}>{place ? `#${place}` : Math.round(profile.plo)}</Text>
          </View>
        )}
      </View>

      {isGuest && available && (
        <View style={st.guest}>
          <View style={st.guestTop}>
            <Icon name="medal" size={22} color={C.pencil} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={acct.strong}>Sign in to get on the leaderboard</Text>
              <Text style={acct.small}>Guests can play ranked too. Sign in and your PLO comes with you.</Text>
            </View>
          </View>
          <Btn title="Sign in" icon="signIn" kind="primary" onPress={() => navigation.navigate("SignIn", { mode: "signin" })} />
        </View>
      )}
    </View>
  );

  let cardTop = null;
  if (load.state === "loading" && !pulling)
    cardTop = (
      <View style={[st.card, st.cardWhole]}>
        <LeaderSkeleton rows={8} />
      </View>
    );
  else if (load.state === "offline")
    cardTop = (
      <View style={[st.card, st.cardWhole]}>
        <AcctEmpty icon="offline" title="Can't load the leaderboard right now" text="Check your connection and try again." action={<Btn title="Try again" icon="restart" onPress={retry} />} />
      </View>
    );
  else if (load.state === "ready" && rows.length === 0)
    cardTop = (
      <View style={[st.card, st.cardWhole]}>
        <AcctEmpty
          icon="trophy"
          title="No one is ranked yet"
          text="Win a ranked match and your name goes at the top."
          action={<Btn title="Go to the Arena" icon="swords" onPress={() => navigation.navigate("Tabs", { screen: "Arena" })} />}
        />
      </View>
    );
  else if (rows.length > 0)
    cardTop = (
      <View style={[st.card, st.cardTop]}>
        {rows.length >= 3 && <Podium rows={rows.slice(0, 3)} myUid={myUid} />}
        <LeaderHead />
      </View>
    );

  return (
    <Screen scroll={false} contentStyle={{ paddingHorizontal: 0, paddingBottom: 0 }}>
      <FlatList
        data={rows}
        keyExtractor={(r, i) => r.uid || String(i)}
        renderItem={({ item, index }) => (
          <View style={[st.card, index === rows.length - 1 && st.cardBottom]}>
            <LeaderLine row={item} rank={index + 1} me={item.uid === myUid} />
          </View>
        )}
        ListHeaderComponent={
          <>
            {header}
            {cardTop}
          </>
        }
        contentContainerStyle={{ padding: PAD, paddingBottom: 28 }}
        initialNumToRender={20}
        windowSize={11}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            onRefresh={() => {
              setPulling(true);
              retry();
            }}
            colors={[C.green]}
            tintColor={C.green}
            progressBackgroundColor={C.raised}
          />
        }
      />
    </Screen>
  );
}

/** The top three on steps: second, first, third. The steps rise when the screen opens. */
function Podium({ rows, myUid }: { rows: Profile[]; myUid?: string }) {
  const nav = useNavigation();
  const motion = useSettings().motion;
  const rise = useRef(new Animated.Value(motion === "reduced" ? 1 : 0)).current;
  useEffect(() => {
    if (motion === "reduced") {
      rise.setValue(1);
      return;
    }
    Animated.timing(rise, { toValue: 1, duration: 700, delay: 150, easing: Easing.out(Easing.back(1.4)), useNativeDriver: false }).start();
  }, [motion, rise]);
  return (
    <View style={st.podium}>
      {[1, 0, 2].map((i) => {
        const r = rows[i];
        const me = r.uid === myUid;
        const h = STEP_HEIGHT[i];
        return (
          <Pressable
            key={r.uid || i}
            style={st.step}
            onPress={() => r.uid && nav.navigate("Profile", { uid: r.uid })}
            accessibilityRole="button"
            accessibilityLabel={`${i + 1}. ${r.name}, PLO ${Math.round(r.plo)}`}
          >
            <View style={st.stepWho}>
              {i === 0 && <Icon name="crown" size={26} color={C.gold} />}
              <Avatar name={r.name} size={i === 0 ? 52 : 44} />
              <Text style={[st.stepName, me && { color: C.green }]} numberOfLines={1}>
                {r.name}
              </Text>
              <Text style={st.stepPlo}>{Math.round(r.plo)}</Text>
            </View>
            <Animated.View
              style={[
                st.block,
                i === 0 && st.blockFirst,
                {
                  height: rise.interpolate({ inputRange: [0, 1], outputRange: [h * 0.2, h] }),
                  opacity: rise.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
                },
              ]}
            >
              <Text style={[st.blockNum, i === 0 && { color: C.green }]}>{i + 1}</Text>
            </Animated.View>
          </Pressable>
        );
      })}
    </View>
  );
}
const STEP_HEIGHT = [96, 70, 52];

const st = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  mine: { alignItems: "flex-end", paddingBottom: 2 },
  mineLabel: { color: C.pencil, fontSize: 12.5, fontWeight: "700" },
  mineNum: { fontFamily: F.display, color: C.green, fontSize: 22, letterSpacing: -0.4, fontVariant: ["tabular-nums"] },
  guest: { backgroundColor: C.table, borderRadius: R.plate, padding: 16, gap: 12 },
  guestTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  card: { backgroundColor: C.table, paddingHorizontal: 4 },
  cardWhole: { borderRadius: R.plate, padding: 4 },
  cardTop: { borderTopLeftRadius: R.plate, borderTopRightRadius: R.plate, paddingTop: 10 },
  cardBottom: { borderBottomLeftRadius: R.plate, borderBottomRightRadius: R.plate, paddingBottom: 4 },
  podium: { flexDirection: "row", alignItems: "flex-end", gap: 10, paddingHorizontal: 8, marginBottom: 8 },
  step: { flex: 1, minWidth: 0, alignItems: "center", gap: 8 },
  stepWho: { alignItems: "center", gap: 3, maxWidth: "100%" },
  stepName: { maxWidth: "100%", color: C.chalk, fontWeight: "700", fontSize: 14.5 },
  stepPlo: { fontFamily: F.displayBold, color: C.green, fontSize: 15, fontVariant: ["tabular-nums"] },
  block: {
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    backgroundColor: C.raised,
    overflow: "hidden",
  },
  blockFirst: { backgroundColor: C.brand2 },
  blockNum: { fontFamily: F.display, color: C.pencil, fontSize: 26 },
});
