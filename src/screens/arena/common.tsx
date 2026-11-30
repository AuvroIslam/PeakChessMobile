// Small pieces the Arena lobby and the match share (website: MatchPage.tsx useNow / formatClock,
// arena.css .arena-pulse, IconBadge, TurnChip).
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { Icon, type IconName } from "../../components/Icon";
import { useSettings } from "../../lib/settings";
import { C, R } from "../../theme";

/** Re-renders every `ms` milliseconds (0 = never) and returns Date.now(). */
export function useNow(ms: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!ms) return;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function formatClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** A piece on a board square with two rings pulsing outward (the search and invite wait). */
export function Pulse({ icon, calm = false, size = 84 }: { icon: IconName; calm?: boolean; size?: number }) {
  const a = useRef(new Animated.Value(0)).current;
  const b = useRef(new Animated.Value(0)).current;
  const motion = useSettings().motion;
  useEffect(() => {
    if (motion === "reduced") return;
    const ring = (v: Animated.Value) => Animated.loop(Animated.timing(v, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    const la = ring(a);
    const lb = ring(b);
    la.start();
    const t = setTimeout(() => lb.start(), 900);
    return () => {
      clearTimeout(t);
      la.stop();
      lb.stop();
      a.setValue(0);
      b.setValue(0);
    };
  }, [a, b, motion]);
  const ringStyle = (v: Animated.Value) => ({
    opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }],
  });
  const border = calm ? C.ruleStrong : C.green;
  return (
    <View style={{ width: size, height: size, marginTop: 14, marginBottom: 22 }}>
      {motion !== "reduced" && (
        <>
          <Animated.View style={[StyleSheet.absoluteFill, cs.ring, { borderColor: border }, ringStyle(a)]} />
          <Animated.View style={[StyleSheet.absoluteFill, cs.ring, { borderColor: border }, ringStyle(b)]} />
        </>
      )}
      <View style={[StyleSheet.absoluteFill, cs.square]}>
        <Icon name={icon} size={Math.round(size * 0.5)} color={C.sheet} />
      </View>
    </View>
  );
}

/** An icon on a raised rounded square (the website's IconBadge). */
export function IconBadge({ name, size = 52, color = C.chalk, bg = C.raised }: { name: IconName; size?: number; color?: string; bg?: string }) {
  return (
    <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Icon name={name} size={Math.round(size * 0.5)} color={color} />
    </View>
  );
}

/** "White to move" / "Black to move" as a chip in the side's own colour. */
export function TurnChip({ side }: { side: "white" | "black" }) {
  const white = side === "white";
  return (
    <View style={[cs.turn, white ? cs.turnW : cs.turnB]}>
      <View style={[cs.disc, white ? cs.discW : cs.discB]} />
      <Text style={[cs.turnText, { color: white ? C.ink : C.chalk }]}>{white ? "White" : "Black"} to move</Text>
    </View>
  );
}

export type Tone = "good" | "bad" | "neutral";
const TONE: Record<Tone, string> = { good: C.green, bad: C.red, neutral: C.ruleStrong };

/** A status / feedback box with a coloured edge (the website's Note). */
export function Note({ tone = "neutral", icon, title, sub }: { tone?: Tone; icon: IconName; title: string; sub?: string }) {
  return (
    <View style={[cs.note, { borderLeftColor: TONE[tone] }]}>
      <Icon name={icon} size={20} color={tone === "neutral" ? C.pencil : TONE[tone]} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={cs.noteTitle}>{title}</Text>
        {sub ? <Text style={cs.noteSub}>{sub}</Text> : null}
      </View>
    </View>
  );
}

const cs = StyleSheet.create({
  note: { flexDirection: "row", gap: 10, padding: 12, paddingLeft: 12, borderRadius: R.ctl, backgroundColor: C.inset, borderLeftWidth: 3 },
  noteTitle: { color: C.chalk, fontWeight: "800", fontSize: 14.5 },
  noteSub: { color: C.chalk2, fontSize: 13, lineHeight: 18 },
  ring: { borderWidth: 2, borderRadius: R.plate },
  square: { backgroundColor: C.boardDark, borderRadius: R.plate, alignItems: "center", justifyContent: "center" },
  turn: { flexDirection: "row", alignItems: "center", gap: 7, height: 34, paddingHorizontal: 12, borderRadius: 999 },
  turnW: { backgroundColor: C.chalk },
  turnB: { backgroundColor: "#0e0d0c", borderWidth: 1, borderColor: C.ruleStrong },
  disc: { width: 14, height: 14, borderRadius: 7 },
  discW: { backgroundColor: "#ffffff", borderWidth: 1.5, borderColor: C.ink },
  discB: { backgroundColor: "#0e0d0c", borderWidth: 1.5, borderColor: C.chalk },
  turnText: { fontWeight: "800", fontSize: 14 },
});
