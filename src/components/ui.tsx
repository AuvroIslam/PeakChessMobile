// The app's building blocks, matching the website's "Fluid" look (fluid.css / core.css there):
// flat dark cards, the one deep-green card per screen, the cream card, solid keys that give way
// a little when pressed, the sliding segmented switch, progress rings and the sunglasses knight.
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop, G } from "react-native-svg";
import { useNavigation } from "@react-navigation/native";
import { C, F, PAD, R } from "../theme";
import { Icon, type IconName } from "./Icon";
import { useSettings } from "../lib/settings";

/* ------------------------------------------------------------------ text */

export function H1({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.h1, style]}>{children}</Text>;
}
export function H2({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.h2, style]}>{children}</Text>;
}
export function Muted({ children, style, small }: { children: ReactNode; style?: StyleProp<TextStyle>; small?: boolean }) {
  return <Text style={[s.muted, small && { fontSize: 13 }, style]}>{children}</Text>;
}
export function T({ children, style, numberOfLines }: { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  return (
    <Text style={[s.text, style]} numberOfLines={numberOfLines}>
      {children}
    </Text>
  );
}

/* ------------------------------------------------------------------ screens */

/** A scrolling page with the website's 16px gutter. `header` stays above the scroll. */
export function Screen({
  children,
  scroll = true,
  header,
  contentStyle,
  edges = "top",
}: {
  children: ReactNode;
  scroll?: boolean;
  header?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  /** "top": a tab screen (the tab bar covers the bottom); "both": a pushed screen */
  edges?: "top" | "both";
}) {
  const insets = useSafeAreaInsets();
  const bottom = edges === "both" ? insets.bottom + 16 : 24;
  return (
    <View style={[s.screen, { paddingTop: insets.top }]}>
      {header}
      {scroll ? (
        <ScrollView contentContainerStyle={[{ padding: PAD, paddingBottom: bottom, gap: 14 }, contentStyle]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1, paddingHorizontal: PAD, paddingBottom: bottom }, contentStyle]}>{children}</View>
      )}
    </View>
  );
}

/** Back arrow, title, and something on the right (for pushed screens). */
export function TopBar({ title, right, onBack }: { title?: string; right?: ReactNode; onBack?: () => void }) {
  const nav = useNavigation();
  return (
    <View style={s.topbar}>
      <IconBtn name="back" label="Back" onPress={onBack ?? (() => nav.goBack())} />
      <Text style={s.topbarTitle} numberOfLines={1}>
        {title ?? ""}
      </Text>
      <View style={{ minWidth: 44, alignItems: "flex-end" }}>{right}</View>
    </View>
  );
}

/* ------------------------------------------------------------------ cards */

/** A press that gives way a little (the website's ".press" and ".btn:active"). */
export function Press({
  children,
  onPress,
  style,
  disabled,
  label,
  scale = 0.97,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  label?: string;
  scale?: number;
}) {
  const v = useRef(new Animated.Value(1)).current;
  const motion = useSettings().motion;
  const to = (x: number) => {
    if (motion === "reduced") return;
    Animated.spring(v, { toValue: x, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  };
  // the style goes on the pressable itself, so width, flex and alignSelf take part in the parent's layout
  return (
    <APressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPressIn={() => to(scale)}
      onPressOut={() => to(1)}
      style={[style, { transform: [{ scale: v }] }]}
    >
      {children}
    </APressable>
  );
}
const APressable = Animated.createAnimatedComponent(Pressable);

export function Card({ children, style, tone = "plain" }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: "plain" | "brand" | "cream" }) {
  return (
    <View style={[s.card, tone === "cream" && s.cream, tone === "brand" && s.brand, style]}>
      {tone === "brand" && <BrandGlow />}
      {children}
    </View>
  );
}

/** The deep-green card's light, top left (radial-gradient in fluid.css). */
export function BrandGlow() {
  return (
    <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id="bg" cx="0" cy="0" rx="120" ry="140" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#26451e" />
          <Stop offset="0.55" stopColor={C.brand} />
          <Stop offset="1" stopColor="#172b13" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill="url(#bg)" />
    </Svg>
  );
}

/** Section heading inside a card, with an optional "See all" on the right. */
export function CardHead({ title, more, onMore }: { title: string; more?: string; onMore?: () => void }) {
  return (
    <View style={s.cardHead}>
      <Text style={s.h2}>{title}</Text>
      {more && (
        <Pressable onPress={onMore} hitSlop={10} style={s.more}>
          <Text style={s.moreText}>{more}</Text>
          <Icon name="next" size={16} color={C.pencil} />
        </Pressable>
      )}
    </View>
  );
}

/* ------------------------------------------------------------------ buttons */

type BtnKind = "primary" | "raised" | "ghost" | "danger" | "cream";

export function Btn({
  title,
  onPress,
  kind = "raised",
  icon,
  big,
  small,
  disabled,
  busy,
  style,
  flex,
}: {
  title: string;
  onPress?: () => void;
  kind?: BtnKind;
  icon?: IconName;
  big?: boolean;
  small?: boolean;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  flex?: boolean;
}) {
  const bg = disabled ? C.raised : kind === "primary" ? C.green : kind === "ghost" ? "transparent" : kind === "danger" ? "#3a2420" : kind === "cream" ? C.ink : C.raised;
  const fg = disabled ? C.disabledText : kind === "primary" ? C.ink : kind === "danger" ? C.red : kind === "cream" ? C.sheet : C.chalk;
  return (
    <Press onPress={disabled || busy ? undefined : onPress} disabled={disabled || busy} label={title} style={[{ flexGrow: flex ? 1 : 0 }, style]} scale={0.96}>
      <View style={[s.btn, { backgroundColor: bg, height: big ? 54 : small ? 36 : 46, paddingHorizontal: small ? 12 : 18 }, kind === "ghost" && s.ghost]}>
        {busy ? <ActivityIndicator color={fg} size="small" /> : icon ? <Icon name={icon} size={big ? 21 : 18} color={fg} /> : null}
        <Text style={[s.btnText, { color: fg, fontSize: big ? 17 : small ? 14 : 15, fontWeight: kind === "primary" ? "800" : "700" }]} numberOfLines={1}>
          {title}
        </Text>
      </View>
    </Press>
  );
}

export function IconBtn({ name, onPress, label, size = 22, color = C.chalk, bg }: { name: IconName; onPress?: () => void; label: string; size?: number; color?: string; bg?: string }) {
  return (
    <Press onPress={onPress} label={label} scale={0.9}>
      <View style={[s.iconBtn, bg ? { backgroundColor: bg } : null]}>
        <Icon name={name} size={size} color={color} />
      </View>
    </Press>
  );
}

/* ------------------------------------------------------------------ segmented switch */

/** A choice of two or three, with a thumb that slides to the picked one (".seg" in fluid.css). */
export function Seg<K extends string>({
  options,
  value,
  onChange,
  tone = "brand",
  style,
}: {
  options: { key: K; label: string; icon?: IconName }[];
  value: K;
  onChange: (k: K) => void;
  /** "brand" on the green card; "dark" on plain cards */
  tone?: "brand" | "dark";
  style?: StyleProp<ViewStyle>;
}) {
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex((o) => o.key === value));
  const x = useRef(new Animated.Value(idx)).current;
  const motion = useSettings().motion;
  useEffect(() => {
    if (motion === "reduced") x.setValue(idx);
    else Animated.spring(x, { toValue: idx, useNativeDriver: true, speed: 16, bounciness: 9 }).start();
  }, [idx, motion, x]);
  const cell = w ? (w - 8) / options.length : 0;
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const on = tone === "brand" ? C.brandText : C.chalk;
  const off = tone === "brand" ? C.brandMuted : C.pencil;
  return (
    <View style={[s.seg, tone === "dark" && { backgroundColor: C.inset }, style]} onLayout={onLayout} accessibilityRole="radiogroup">
      {cell > 0 && (
        <Animated.View
          style={[
            s.segThumb,
            tone === "dark" && { backgroundColor: C.raised, borderColor: "transparent" },
            { width: cell, transform: [{ translateX: Animated.multiply(x, cell) }] },
          ]}
        />
      )}
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable key={o.key} style={s.segBtn} onPress={() => onChange(o.key)} accessibilityRole="radio" accessibilityState={{ selected: active }}>
            {o.icon && <Icon name={o.icon} size={17} color={active ? on : off} />}
            <Text style={[s.segText, { color: active ? on : off }]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------ ring, mascot, chips */

export function Ring({ value, size = 58, stroke = 5, children, tone = "green" }: { value: number; size?: number; stroke?: number; children?: ReactNode; tone?: "green" | "gold" }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  const col = tone === "gold" ? C.gold : C.green;
  const track = tone === "gold" ? "rgba(247, 198, 49, 0.16)" : "rgba(129, 182, 76, 0.16)";
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
          {v > 0 && <Circle cx={size / 2} cy={size / 2} r={r} stroke={col} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - v)} />}
        </G>
        {v > 0 && <Circle cx={size / 2 + r * Math.sin(v * 2 * Math.PI)} cy={size / 2 - r * Math.cos(v * 2 * Math.PI)} r={stroke * 0.75} fill={col} />}
      </Svg>
      <Text style={s.ringMid}>{children}</Text>
    </View>
  );
}

// The coach: a light knight's head in black sunglasses (website: components/icons/coach.tsx).
const HEAD =
  "M24 7.6 C25.6 7.6 27.2 8 28.5 8.8 L31.2 1.6 C33.6 4.4 34.6 8 34.4 11.4 L34.2 17 C34 19.6 31.6 20.6 31 23 C30.8 24.4 31.8 25.6 31.8 27.4 C31.8 30 28.6 31.2 24 31.2 C19.4 31.2 16.2 30 16.2 27.4 C16.2 25.6 17.2 24.4 17 23 C16.4 20.6 14 19.6 13.8 17 L13.6 11.4 C13.4 8 14.4 4.4 16.8 1.6 L19.5 8.8 C20.8 8 22.4 7.6 24 7.6 Z";
const QUIFF = "M19.8 9 C20.4 5.8 23.4 3.6 27.8 4.4 C25.9 5.2 25 6.4 25.2 7.9 Z";
const SHADES_GAP =
  "M13.4 10.5 H34.6 V18.2 C33.6 19.6 32.8 20.3 32 20.3 C28.2 20.3 25.5 18.6 24.6 15.9 H23.4 C22.5 18.6 19.8 20.3 16 20.3 C15.2 20.3 14.4 19.6 13.4 18.2 Z";
const NOSTRILS = "M19.1 27 a1.6 1.3 0 1 0 3.2 0 a1.6 1.3 0 1 0 -3.2 0 Z M25.7 27 a1.6 1.3 0 1 0 3.2 0 a1.6 1.3 0 1 0 -3.2 0 Z";
const SHADES =
  "M10 11.6 H38 V13.4 C37.6 17 35.6 19.2 32 19.2 C28.6 19.2 26.2 17.6 25.4 14.6 H22.6 C21.8 17.6 19.4 19.2 16 19.2 C12.4 19.2 10.4 17 10 13.4 Z";
const GLINTS = "M13.2 17.4 L16.6 13.4 H18.2 L14.8 17.4 Z M29 17.4 L32.4 13.4 H34 L30.6 17.4 Z";
const MANE = "M13.6 21.2 C11.2 22.4 8.2 23.6 6.4 27.2 C8.4 26.8 9.8 27.2 10.6 28.4 C9.6 29.4 9 30.4 8.8 31.6 C11.4 30.6 13.8 29.8 15 28.6 C14.6 26 15 23.6 13.6 21.2 Z";

/** The coach mascot, floating gently (unless motion is reduced). */
export function Mascot({ size = 46, float = true }: { size?: number; float?: boolean }) {
  const t = useRef(new Animated.Value(0)).current;
  const motion = useSettings().motion;
  const moving = float && motion !== "reduced";
  useEffect(() => {
    if (!moving) {
      t.setValue(0.5);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 2100, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 2100, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [moving, t]);
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.05] });
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ["-2deg", "2deg"] });
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ translateY }, { rotate }] }}>
      <Svg viewBox="0 0 48 48" width={size} height={size}>
        <G transform="translate(-5.7 1.1) scale(1.4)">
          <Path d={MANE} fill={C.sheet} />
          <Path d={QUIFF} fill={C.sheet} />
          <Path d={`${HEAD} ${SHADES_GAP} ${NOSTRILS}`} fillRule="evenodd" fill={C.sheet} />
          <Path d={SHADES} fill="#141312" stroke={C.sheet} strokeWidth={1.1} strokeLinejoin="round" />
          <Path d={GLINTS} fill={C.sheet} />
        </G>
      </Svg>
    </Animated.View>
  );
}

/** "Good morning" / "Good afternoon" / "Good evening" by the player's clock. */
export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 5) return "Up late";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

/** A number that counts up to its value once (the website's CountUp). */
export function CountUp({ value, style }: { value: number; style?: StyleProp<TextStyle> }) {
  const [shown, setShown] = useState(value);
  const motion = useSettings().motion;
  const from = useRef(0);
  useEffect(() => {
    if (motion === "reduced" || value === from.current) {
      setShown(value);
      from.current = value;
      return;
    }
    const start = Date.now();
    const a = from.current;
    let raf = 0;
    const step = () => {
      const k = Math.min(1, (Date.now() - start) / 700);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(a + (value - a) * e));
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, motion]);
  return <Text style={style}>{shown}</Text>;
}

/** PLO badge (the website's PloChip): the number, "?" while provisional. */
export function PloChip({ plo, provisional, style }: { plo: number; provisional?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.plo, style]}>
      <Text style={s.ploLabel}>PLO</Text>
      <Text style={s.ploNum}>
        {Math.round(plo)}
        {provisional ? "?" : ""}
      </Text>
    </View>
  );
}

/** Grey placeholder bar while something loads. */
export function Skeleton({ height = 44, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[{ height, borderRadius: R.ctl, backgroundColor: C.hover, opacity: v }, style]} />;
}

/** A short message with an icon (empty lists, errors). */
export function Empty({ icon, text, action }: { icon: IconName; text: string; action?: ReactNode }) {
  return (
    <View style={s.empty}>
      <Icon name={icon} size={24} color={C.pencil} />
      <Text style={[s.muted, { textAlign: "center" }]}>{text}</Text>
      {action}
    </View>
  );
}

export const ui = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  num: { fontVariant: ["tabular-nums"] },
  display: { fontFamily: F.display, color: C.chalk },
  input: {
    height: 48,
    borderRadius: R.ctl,
    backgroundColor: C.inset,
    borderWidth: 1,
    borderColor: C.rule,
    color: C.chalk,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  error: { color: C.red, fontSize: 13.5 },
});

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.hall },
  text: { color: C.chalk, fontSize: 15 },
  h1: { fontFamily: F.display, color: C.chalk, fontSize: 26, letterSpacing: -0.6, lineHeight: 31 },
  h2: { fontFamily: F.displayBold, color: C.chalk, fontSize: 19, letterSpacing: -0.3 },
  muted: { color: C.pencil, fontSize: 14.5, lineHeight: 20 },
  topbar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, height: 52, gap: 4 },
  topbarTitle: { flex: 1, color: C.chalk, fontSize: 17, fontWeight: "700", textAlign: "center" },
  card: { backgroundColor: C.table, borderRadius: R.card, padding: 18, overflow: "hidden" },
  brand: { backgroundColor: C.brand },
  cream: { backgroundColor: C.sheet },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  more: { flexDirection: "row", alignItems: "center", gap: 2 },
  moreText: { color: C.pencil, fontSize: 14, fontWeight: "600" },
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: R.ctl },
  ghost: { borderWidth: 1, borderColor: C.rule },
  btnText: { letterSpacing: -0.1 },
  iconBtn: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  seg: { flexDirection: "row", padding: 4, borderRadius: 13, backgroundColor: "rgba(0,0,0,0.25)" },
  segThumb: {
    position: "absolute",
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 10,
    backgroundColor: C.brand2,
    borderWidth: 1,
    borderColor: "rgba(167, 199, 140, 0.25)",
  },
  segBtn: { flex: 1, height: 38, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 8 },
  segText: { fontWeight: "700", fontSize: 14.5 },
  ringMid: { color: C.chalk, fontWeight: "800", fontSize: 15 },
  plo: { flexDirection: "row", alignItems: "baseline", gap: 5, backgroundColor: C.raised, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  ploLabel: { color: C.pencil, fontSize: 11.5, fontWeight: "800", letterSpacing: 0.6 },
  ploNum: { color: C.chalk, fontSize: 15, fontWeight: "800", fontVariant: ["tabular-nums"] },
  empty: { alignItems: "center", gap: 10, paddingVertical: 22, paddingHorizontal: 12 },
});
