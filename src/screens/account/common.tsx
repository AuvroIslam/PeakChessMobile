// Small pieces the account screens share (Leaderboard, Profile, Settings, Sign in): the sideways tab
// row (website ".tabs" / ".set-nav" on phones), the notice line (".signin-msg"), field labels, the
// on/off switch, the empty/offline block (".acct-empty") and the site colours (play-review.css).
import { useEffect, useRef, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View, type ScrollViewInstance } from "react-native";
import type { GameSite } from "../../lib/gameImport";
import { Icon, type IconName } from "../../components/Icon";
import { C, F, R } from "../../theme";

/** Chess.com green and Lichess orange, as on the website (".rv-site-dot"). */
export const SITE_COLOR: Record<GameSite, string> = { chesscom: C.green, lichess: "#e8913a" };

/** A row of tabs that scrolls sideways when it doesn't fit, keeping the open one in view. */
export function TabRow<K extends string>({
  tabs,
  value,
  onChange,
  tone = "inset",
}: {
  tabs: { key: K; label: string; icon?: IconName }[];
  value: K;
  onChange: (k: K) => void;
  /** "inset": inside a card (".tabs"); "table": on the page background (".set-nav") */
  tone?: "inset" | "table";
}) {
  const ref = useRef<ScrollViewInstance>(null);
  const xs = useRef<Partial<Record<K, number>>>({});
  useEffect(() => {
    const x = xs.current[value];
    if (x !== undefined) ref.current?.scrollTo({ x: Math.max(0, x - 6), animated: true });
  }, [value]);
  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[st.tabs, tone === "table" && st.tabsTable]}
      contentContainerStyle={st.tabsInner}
      accessibilityRole="tablist"
    >
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <Pressable
            key={t.key}
            onPress={() => onChange(t.key)}
            onLayout={(e) => {
              xs.current[t.key] = e.nativeEvent.layout.x;
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [st.tab, tone === "table" && st.tabTall, on && st.tabOn, pressed && !on && { backgroundColor: C.hover }]}
          >
            {t.icon && <Icon name={t.icon} size={17} color={on ? C.green : C.pencil} />}
            <Text style={[st.tabText, on && { color: C.chalk }]} numberOfLines={1}>
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** A notice with a coloured edge: "bad" for errors, "good" for done. */
export function Msg({ tone, icon, children }: { tone: "bad" | "good"; icon: IconName; children: ReactNode }) {
  const col = tone === "bad" ? C.red : C.green;
  return (
    <View style={[st.msg, { borderLeftColor: col }]} accessibilityRole={tone === "bad" ? "alert" : "text"}>
      <Icon name={icon} size={16} color={col} />
      <Text style={st.msgText}>{children}</Text>
    </View>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={st.label}>{children}</Text>;
}

/** Small uppercase heading (".acct-kicker"). */
export function Kicker({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[st.kicker, style]}>{children}</Text>;
}

/** The on/off switch, in the theme's green. */
export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      accessibilityLabel={label}
      trackColor={{ false: C.raised, true: C.green }}
      thumbColor={C.chalk}
      ios_backgroundColor={C.raised}
    />
  );
}

/** Empty, offline and "not found" states: one centred group (".acct-empty"). */
export function AcctEmpty({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <View style={st.empty}>
      <Icon name={icon} size={26} color={C.pencil} />
      <Text style={st.emptyTitle}>{title}</Text>
      {text ? <Text style={st.emptyText}>{text}</Text> : null}
      {action}
    </View>
  );
}

/** "Today", "Yesterday", "3 days ago", then "12 Nov". */
export function whenPlayed(ms: number): string {
  const day = (t: number) => Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000);
  const ago = day(Date.now()) - day(ms);
  if (ago <= 0) return "Today";
  if (ago === 1) return "Yesterday";
  if (ago < 7) return `${ago} days ago`;
  return shortDate(ms);
}

/** "12 Nov" style date, with a fallback when the phone has no Intl data. */
export function shortDate(ms: number): string {
  const d = new Date(ms);
  try {
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return `${d.getDate()}/${d.getMonth() + 1}`;
  }
}

/** "just now", "5 min ago", "3 h ago", then a date (the website's HistoryList). */
export function timeAgo(at: number): string {
  const mins = Math.round((Date.now() - at) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return shortDate(at);
}

export const acct = StyleSheet.create({
  title: { fontFamily: F.display, color: C.chalk, fontSize: 26, letterSpacing: -0.6, lineHeight: 31 },
  lead: { color: C.chalk2, fontSize: 14.5, lineHeight: 21 },
  strong: { color: C.chalk, fontWeight: "700", fontSize: 15 },
  small: { color: C.pencil, fontSize: 13.5, lineHeight: 19 },
  tiny: { color: C.pencil, fontSize: 12.5, lineHeight: 17 },
  error: { color: C.red, fontSize: 13, lineHeight: 18 },
  num: { fontVariant: ["tabular-nums"] },
});

const st = StyleSheet.create({
  tabs: { flexGrow: 0, backgroundColor: C.inset, borderRadius: R.ctl + 3 },
  tabsTable: { backgroundColor: C.table, borderRadius: 16 },
  tabsInner: { flexGrow: 1, padding: 3, gap: 3 },
  tab: { flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 36, paddingHorizontal: 12, borderRadius: R.ctl },
  tabTall: { minHeight: 40 },
  tabOn: { backgroundColor: C.raised },
  tabText: { color: C.pencil, fontSize: 14, fontWeight: "600" },
  msg: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingVertical: 9, paddingHorizontal: 11, borderRadius: R.ctl, backgroundColor: C.hall, borderLeftWidth: 3 },
  msgText: { flex: 1, color: C.chalk, fontSize: 14, lineHeight: 19.5, marginTop: -1 },
  label: { color: C.pencil, fontSize: 13, fontWeight: "600" },
  kicker: { color: C.pencil, fontSize: 11, fontWeight: "700", letterSpacing: 0.7, textTransform: "uppercase" },
  empty: { alignItems: "center", gap: 6, paddingVertical: 28, paddingHorizontal: 16 },
  emptyTitle: { color: C.chalk, fontSize: 15, fontWeight: "700", textAlign: "center" },
  emptyText: { color: C.pencil, fontSize: 13.5, lineHeight: 19, textAlign: "center", maxWidth: 300, marginBottom: 8 },
});
