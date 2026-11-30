// A real position as card art: a small board, tilted, with a soft shadow (the website's ArtBoard).
// Always the green board, whatever the board colour setting, so the art looks the same for everyone.
import type { ReactNode } from "react";
import { PixelRatio, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { SvgXml } from "react-native-svg";
import { Chess } from "chess.js";
import { PIECE_XML } from "./pieceSvgs";

const LIGHT = "#ebecd0";
const DARK = "#739552";

export function ArtBoard({
  fen,
  size,
  tilt = 0,
  marks = [],
  style,
  children,
}: {
  fen: string;
  size: number;
  tilt?: number;
  /** squares that glow green */
  marks?: string[];
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const sq = Math.floor((size / 8) * PixelRatio.get()) / PixelRatio.get();
  const board = new Chess(fen).board();
  const cells = [];
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const name = `${"abcdefgh"[c]}${8 - r}`;
      const p = board[r][c];
      cells.push(
        <View key={name} style={{ position: "absolute", left: c * sq, top: r * sq, width: sq, height: sq, backgroundColor: (r + c) % 2 ? DARK : LIGHT }}>
          {marks.includes(name) && <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(129,182,76,0.65)" }]} />}
          {p && <SvgXml xml={PIECE_XML[(p.color === "w" ? "w" : "b") + p.type.toUpperCase()]} width={sq} height={sq} />}
        </View>,
      );
    }
  return (
    <View pointerEvents="none" style={[st.wrap, { width: size, height: size, transform: [{ rotate: `${tilt}deg` }] }, style]}>
      <View style={[st.board, { width: sq * 8, height: sq * 8 }]}>{cells}</View>
      {children}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { shadowColor: "#000", shadowOpacity: 0.55, shadowRadius: 18, shadowOffset: { width: 0, height: 14 }, elevation: 14, borderRadius: 8 },
  board: { borderRadius: 8, overflow: "hidden" },
});
