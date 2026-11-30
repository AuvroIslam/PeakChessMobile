// A reminder on result screens (ranked match, puzzle run, position run) for players without an
// account: what they just earned lives on this phone only until they sign up (website: SaveNudge).
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { useAuth } from "../lib/auth";
import { C, F } from "../theme";
import { Icon } from "./Icon";
import { BrandGlow, Btn } from "./ui";

/** `what`: e.g. "this rating" or "your best score" */
export function SaveNudge({ what }: { what: string }) {
  const { user, isGuest, loading, available } = useAuth();
  const nav = useNavigation();
  if (loading || !available || (user && !isGuest)) return null;
  return (
    <View style={st.box}>
      <BrandGlow />
      <View style={st.top}>
        <View style={st.icon}>
          <Icon name="shield" size={22} color={C.green} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={st.title}>Save your progress</Text>
          <Text style={st.text}>
            You're playing as a guest, so {what} stays on this phone only. Create a free account to keep it everywhere and get on the leaderboard.
          </Text>
        </View>
      </View>
      <View style={st.actions}>
        <Btn title="Sign up" kind="primary" small onPress={() => nav.navigate("SignIn", { mode: "signup" })} style={{ minWidth: 110 }} />
        <Pressable onPress={() => nav.navigate("SignIn", { mode: "signin" })} hitSlop={10}>
          <Text style={st.login}>Log in</Text>
        </Pressable>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  box: { borderRadius: 16, padding: 14, paddingHorizontal: 16, gap: 12, overflow: "hidden", backgroundColor: C.brand },
  top: { flexDirection: "row", gap: 14 },
  icon: { width: 42, height: 42, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.25)", alignItems: "center", justifyContent: "center" },
  title: { fontFamily: F.display, fontSize: 16, color: "#fff" },
  text: { color: C.brandMuted, fontSize: 13.5, lineHeight: 19 },
  actions: { flexDirection: "row", alignItems: "center", gap: 16, marginLeft: 56 },
  login: { color: C.brandText, fontWeight: "700", fontSize: 14, textDecorationLine: "underline" },
});
