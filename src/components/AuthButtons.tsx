// Sign up / Log in for guests, at the top right of the main screens (the website's AuthButtons).
// Signed-in players see their avatar instead, which opens their profile.
import { StyleSheet, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { useAuth } from "../lib/auth";
import { C, R } from "../theme";
import { Avatar } from "./Players";
import { Press } from "./ui";

export function AuthButtons({ compact = true }: { compact?: boolean } = {}) {
  const { isGuest, loading, profile, available } = useAuth();
  const nav = useNavigation();
  if (loading) return null;
  if (!isGuest && profile)
    return (
      <Press onPress={() => nav.navigate("Profile", {})} label="Your profile" scale={0.92}>
        <Avatar name={profile.name} size={40} />
      </Press>
    );
  if (!available) return null;
  // phones have little room next to a title: one Sign in key, like the website's phone top bar
  // (the sign-in screen switches between Log in and Create account)
  if (compact)
    return (
      <Press onPress={() => nav.navigate("SignIn", { mode: "signin" })} label="Sign in" scale={0.94}>
        <View style={[st.btn, st.primary]}>
          <Text style={st.primaryText}>Sign in</Text>
        </View>
      </Press>
    );
  return (
    <View style={st.row}>
      <Press onPress={() => nav.navigate("SignIn", { mode: "signin" })} label="Log in" scale={0.94}>
        <View style={[st.btn, st.ghost]}>
          <Text style={st.ghostText}>Log in</Text>
        </View>
      </Press>
      <Press onPress={() => nav.navigate("SignIn", { mode: "signup" })} label="Sign up" scale={0.94}>
        <View style={[st.btn, st.primary]}>
          <Text style={st.primaryText}>Sign up</Text>
        </View>
      </Press>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: "row", gap: 8 },
  btn: { height: 38, paddingHorizontal: 13, borderRadius: R.ctl, alignItems: "center", justifyContent: "center" },
  ghost: { backgroundColor: C.raised },
  primary: { backgroundColor: C.green },
  ghostText: { color: C.chalk, fontWeight: "700", fontSize: 14.5 },
  primaryText: { color: C.ink, fontWeight: "800", fontSize: 14.5 },
});
