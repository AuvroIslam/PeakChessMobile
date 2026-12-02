// PeakChess for Android. Same accounts, PLO, arena and leaderboard as peakchess.tech.
// Shell: the fonts, accounts and arena providers, settings sync, and the navigation (bottom tabs
// like the website's phone layout, with match, runs, profile and the rest pushed on top).
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { useFonts, BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold } from "@expo-google-fonts/bricolage-grotesque";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { DarkTheme, NavigationContainer, type Theme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { AuthProvider } from "./src/lib/auth";
import { ArenaProvider } from "./src/lib/arena";
import { startCloudPrefs } from "./src/lib/cloudPrefs";
import { Icon, type IconName } from "./src/components/Icon";
import { C } from "./src/theme";
import type { StackParams, TabParams } from "./src/nav";
import { HomeScreen } from "./src/screens/HomeScreen";
import { ArenaScreen } from "./src/screens/ArenaScreen";
import { RunsScreen } from "./src/screens/RunsScreen";
import { LeaderboardScreen } from "./src/screens/LeaderboardScreen";
import { LearnScreen } from "./src/screens/LearnScreen";
import { MatchScreen } from "./src/screens/MatchScreen";
import { PuzzleRunScreen } from "./src/screens/PuzzleRunScreen";
import { PositionRunScreen } from "./src/screens/PositionRunScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { SignInScreen } from "./src/screens/SignInScreen";
import { OpeningsScreen } from "./src/screens/OpeningsScreen";
import { OpeningScreen } from "./src/screens/OpeningScreen";
import { ReviewScreen } from "./src/screens/ReviewScreen";
import { EngineHost } from "./src/components/EngineHost";

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
startCloudPrefs();

const Stack = createNativeStackNavigator<StackParams>();
const Tab = createBottomTabNavigator<TabParams>();

const THEME: Theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: C.hall, card: C.hall, text: C.chalk, border: C.rule, primary: C.green, notification: C.red },
};

const TAB_ICON: Record<keyof TabParams, IconName> = { Home: "home", Arena: "swords", Runs: "runs", Ranks: "trophy", Learn: "learn" };

function Tabs() {
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: C.chalk,
        tabBarInactiveTintColor: C.pencil,
        tabBarStyle: { backgroundColor: "#1c1b18", borderTopColor: C.rule, height: 62 + insets.bottom, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 11.5, fontWeight: "700" },
        tabBarIcon: ({ focused }) => (
          <View style={[st.tabIcon, focused && st.tabIconOn]}>
            <Icon name={TAB_ICON[route.name]} size={22} color={focused ? C.green : C.pencil} />
          </View>
        ),
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Arena" component={ArenaScreen} />
      <Tab.Screen name="Runs" component={RunsScreen} />
      <Tab.Screen name="Ranks" component={LeaderboardScreen} />
      <Tab.Screen name="Learn" component={LearnScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({ BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold });
  useEffect(() => {
    if (fontsLoaded) void SplashScreen.hideAsync().catch(() => undefined);
  }, [fontsLoaded]);
  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: C.hall }} />;
  return (
    <SafeAreaProvider style={{ backgroundColor: C.hall }}>
      <StatusBar style="light" />
      <EngineHost />
      <AuthProvider>
        <ArenaProvider>
          <NavigationContainer theme={THEME}>
            <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.hall }, animation: "slide_from_right" }}>
              <Stack.Screen name="Tabs" component={Tabs} />
              <Stack.Screen name="Match" component={MatchScreen} options={{ gestureEnabled: false, animation: "fade" }} />
              <Stack.Screen name="PuzzleRun" component={PuzzleRunScreen} />
              <Stack.Screen name="PositionRun" component={PositionRunScreen} />
              <Stack.Screen name="SignIn" component={SignInScreen} options={{ animation: "slide_from_bottom" }} />
              <Stack.Screen name="Profile" component={ProfileScreen} />
              <Stack.Screen name="Settings" component={SettingsScreen} />
              <Stack.Screen name="Openings" component={OpeningsScreen} />
              <Stack.Screen name="Opening" component={OpeningScreen} />
              <Stack.Screen name="Review" component={ReviewScreen} />
            </Stack.Navigator>
          </NavigationContainer>
        </ArenaProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  tabIcon: { width: 46, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  tabIconOn: { backgroundColor: C.greenWash },
});
