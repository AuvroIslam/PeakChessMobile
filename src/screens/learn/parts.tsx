// Small pieces of the Learn screens: the windowed course art (the website's ArtBoard with
// view/arrows/spots), the cream card's gold ring, notes, the move list and **bold** text.
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle } from "react-native";
import Svg, { Circle, G, Line, Polygon, Rect } from "react-native-svg";
import { ArtBoard } from "../../components/ArtBoard";
import { Icon, type IconName } from "../../components/Icon";
import { C, R } from "../../theme";

/* ------------------------------------------------------------------ course art */

export interface ArtArrow {
  from: string;
  to: string;
  tone?: "best" | "idea";
}

const ARROW_TONE = { best: "rgba(150, 190, 70, 0.95)", idea: "rgba(255, 170, 0, 0.95)" };

function centre(sq: string): [number, number] {
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]);
  return [f + 0.5, 8 - r + 0.5];
}

/** A window onto part of a real position, tilted, with arrows, red marks and green spots. */
export function CourseArt({
  fen,
  view,
  width,
  tilt = -3,
  arrows = [],
  marks = [],
  spots = [],
}: {
  fen: string;
  /** corner squares, top left and bottom right, e.g. ["b7", "g4"] */
  view: [string, string];
  width: number;
  tilt?: number;
  arrows?: ArtArrow[];
  marks?: string[];
  spots?: string[];
}) {
  const [tl, br] = view;
  const f0 = tl.charCodeAt(0) - 97;
  const f1 = br.charCodeAt(0) - 97;
  const r0 = Number(tl[1]);
  const r1 = Number(br[1]);
  const sq = width / (f1 - f0 + 1);
  const height = sq * (r0 - r1 + 1);
  const left = -f0 * sq;
  const top = -(8 - r0) * sq;
  return (
    <View pointerEvents="none" style={[st.artWrap, { width, height, transform: [{ rotate: `${tilt}deg` }] }]}>
      <View style={[st.artWindow, { width, height }]}>
        <View style={{ position: "absolute", left, top, width: sq * 8, height: sq * 8 }}>
          <ArtBoard fen={fen} size={sq * 8} style={st.flat} />
          <Svg style={StyleSheet.absoluteFill} viewBox="0 0 8 8">
            {marks.map((m) => {
              const [x, y] = centre(m);
              return <Rect key={`m${m}`} x={x - 0.5} y={y - 0.5} width={1} height={1} fill="rgba(255, 90, 71, 0.55)" />;
            })}
            {spots.map((m) => {
              const [x, y] = centre(m);
              return <Rect key={`s${m}`} x={x - 0.5} y={y - 0.5} width={1} height={1} fill="rgba(150, 200, 60, 0.5)" />;
            })}
            {arrows.map((a, i) => {
              const [x1, y1] = centre(a.from);
              const [x2, y2] = centre(a.to);
              const len = Math.hypot(x2 - x1, y2 - y1);
              const ux = (x2 - x1) / len;
              const uy = (y2 - y1) / len;
              const hx = x2 - ux * 0.42;
              const hy = y2 - uy * 0.42;
              const px = -uy * 0.24;
              const py = ux * 0.24;
              const col = ARROW_TONE[a.tone ?? "best"];
              return (
                <G key={i}>
                  <Line x1={x1} y1={y1} x2={hx} y2={hy} stroke={col} strokeWidth={0.2} strokeLinecap="round" />
                  <Polygon points={`${x2 - ux * 0.08},${y2 - uy * 0.08} ${hx + px},${hy + py} ${hx - px},${hy - py}`} fill={col} />
                </G>
              );
            })}
          </Svg>
        </View>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ level ring (cream card) */

/** The gold ring as it looks on the cream card (darker gold, ink track: learn.css ".learn-level .ring"). */
export function LevelRing({ value, size = 72, stroke = 6, children }: { value: number; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  const col = "#c58a00";
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(33, 31, 28, 0.12)" strokeWidth={stroke} fill="none" />
          {v > 0 && <Circle cx={size / 2} cy={size / 2} r={r} stroke={col} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - v)} />}
        </G>
        {v > 0 && <Circle cx={size / 2 + r * Math.sin(v * 2 * Math.PI)} cy={size / 2 - r * Math.cos(v * 2 * Math.PI)} r={stroke * 0.75} fill={col} />}
      </Svg>
      {children}
    </View>
  );
}

/* ------------------------------------------------------------------ text with **bold** */

export function Md({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <Text style={[st.md, style]}>
      {parts.map((p, i) =>
        p.startsWith("**") && p.endsWith("**") ? (
          <Text key={i} style={{ fontWeight: "800", color: C.chalk }}>
            {p.slice(2, -2)}
          </Text>
        ) : (
          p
        ),
      )}
    </Text>
  );
}

/* ------------------------------------------------------------------ note */

export type NoteTone = "good" | "bad" | "win" | "info" | "neutral";

const NOTE_EDGE: Record<NoteTone, string> = { good: C.green, bad: C.red, win: C.gold, info: C.pencil, neutral: C.rule };
const NOTE_ICON: Record<NoteTone, string> = { good: C.green, bad: C.red, win: C.gold, info: C.pencil, neutral: C.chalk };

/** The website's Note: a dark slip with a coloured edge, an icon and a title. */
export function Note({ tone, icon, title, children }: { tone: NoteTone; icon: IconName; title: ReactNode; children?: ReactNode }) {
  return (
    <View style={[st.note, { borderLeftColor: NOTE_EDGE[tone] }]}>
      <View style={st.noteHead}>
        <Icon name={icon} size={18} color={NOTE_ICON[tone]} />
        <Text style={st.noteTitle}>{title}</Text>
      </View>
      {children ? <View style={{ marginTop: 4, gap: 4 }}>{children}</View> : null}
    </View>
  );
}

/* ------------------------------------------------------------------ move list */

/** "1. e4 e5 2. Nf3 ..." with the current move picked out; tap a move to go to it. */
export function MoveList({ sans, current, onSelect, emptyText }: { sans: string[]; current: number; onSelect?: (ply: number) => void; emptyText?: string }) {
  if (!sans.length) return emptyText ? <Text style={st.moveEmpty}>{emptyText}</Text> : null;
  const rows: ReactNode[] = [];
  for (let i = 0; i < sans.length; i += 2) {
    rows.push(
      <View key={i} style={st.movePair}>
        <Text style={st.moveNo}>{i / 2 + 1}.</Text>
        <MoveCell san={sans[i]} ply={i + 1} current={current} onSelect={onSelect} />
        {sans[i + 1] ? <MoveCell san={sans[i + 1]} ply={i + 2} current={current} onSelect={onSelect} /> : null}
      </View>,
    );
  }
  return <View style={st.moves}>{rows}</View>;
}

function MoveCell({ san, ply, current, onSelect }: { san: string; ply: number; current: number; onSelect?: (ply: number) => void }) {
  const on = ply === current;
  return (
    <Pressable onPress={onSelect ? () => onSelect(ply) : undefined} disabled={!onSelect} hitSlop={4} style={[st.moveCell, on && st.moveOn]}>
      <Text style={[st.moveSan, on && { color: C.chalk }, ply > current && { color: C.disabledText }]}>{san}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  artWrap: { shadowColor: "#000", shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 14 }, elevation: 14, borderRadius: 12 },
  artWindow: { borderRadius: 12, overflow: "hidden" },
  flat: { position: "absolute", left: 0, top: 0, elevation: 0, shadowOpacity: 0 },
  md: { color: C.chalk2, fontSize: 14.5, lineHeight: 21 },
  note: { backgroundColor: C.hall, borderLeftWidth: 3, borderRadius: R.ctl, paddingVertical: 10, paddingHorizontal: 12 },
  noteHead: { flexDirection: "row", alignItems: "center", gap: 7 },
  noteTitle: { flex: 1, color: C.chalk, fontWeight: "700", fontSize: 15 },
  moves: { flexDirection: "row", flexWrap: "wrap", columnGap: 6, rowGap: 2 },
  movePair: { flexDirection: "row", alignItems: "center" },
  moveNo: { color: C.pencil, fontSize: 13.5, fontVariant: ["tabular-nums"], marginRight: 2 },
  moveCell: { paddingHorizontal: 5, paddingVertical: 3, borderRadius: R.mark },
  moveOn: { backgroundColor: C.raised },
  moveSan: { color: C.chalk2, fontSize: 14.5, fontWeight: "600" },
  moveEmpty: { color: C.pencil, fontSize: 14 },
});
