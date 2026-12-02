// The chessboard (the website's Board.tsx, for touch): tap a piece then a square, or drag it.
// Colours, coordinates, move dots, the last-move tint and the slide speed come from Settings.
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, PixelRatio, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import Svg, { Line, Polygon } from "react-native-svg";
import { SvgXml } from "react-native-svg";
import { Chess, type Square } from "chess.js";
import { ANIMATION_MS, boardColors, useSettings } from "../lib/settings";
import { PIECE_XML } from "./pieceSvgs";

export type Movable = "white" | "black" | "both" | "none";
export interface BoardArrow {
  from: string;
  to: string;
  color: string;
}

export const ARROW = {
  best: "rgba(150, 190, 70, 0.85)",
  idea: "rgba(255, 170, 0, 0.85)",
  threat: "rgba(230, 70, 60, 0.85)",
};

const LAST_MOVE = "rgba(255, 255, 51, 0.45)";
const SELECTED = "rgba(255, 255, 51, 0.6)";
const FILES = "abcdefgh";

export interface BoardProps {
  fen: string;
  size: number;
  orientation?: "white" | "black";
  /** Return true if the move was taken. Promotions: the caller asks which piece. */
  onMove?: (from: Square, to: Square) => boolean;
  movable?: Movable;
  lastMove?: [string, string] | null;
  /** square -> background colour, drawn over everything else */
  highlights?: Record<string, string>;
  arrows?: BoardArrow[];
  /** a still picture: no coordinates, no input */
  still?: boolean;
}

export const Piece = memo(function Piece({ code, size }: { code: string; size: number }) {
  return <SvgXml xml={PIECE_XML[code]} width={size} height={size} />;
});

/** Where a square sits on screen (0..7 col and row from the top left). */
function place(sq: string, flipped: boolean) {
  const f = FILES.indexOf(sq[0]);
  const r = Number(sq[1]) - 1;
  return flipped ? { col: 7 - f, row: r } : { col: f, row: 7 - r };
}

export function Board({ fen, size: wanted, orientation = "white", onMove, movable = "none", lastMove, highlights, arrows, still }: BoardProps) {
  const settings = useSettings();
  const { light, dark } = boardColors(settings);
  const flipped = orientation === "black";
  // whole device pixels per square, so no hairline seams show between squares
  const sq = PixelRatio.roundToNearestPixel(Math.floor((wanted / 8) * PixelRatio.get()) / PixelRatio.get());
  const size = sq * 8;
  const [selected, setSelected] = useState<Square | null>(null);
  const [drag, setDrag] = useState<Square | null>(null);
  const dragXY = useRef(new Animated.ValueXY()).current;
  const origin = useRef({ x: 0, y: 0 });
  const skipSlide = useRef(false);

  const game = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return null;
    }
  }, [fen]);

  useEffect(() => setSelected(null), [fen]);

  const turn = game?.turn() === "w" ? "white" : "black";
  const canMove = !still && !!game && !!onMove && (movable === "both" || movable === turn) && !game.isGameOver();

  // the board was locked (time up, waiting for a verdict): drop the selection and its dots
  useEffect(() => {
    if (!canMove) {
      setSelected(null);
      setDrag(null);
    }
  }, [canMove]);

  const targets = useMemo(() => (game && selected ? game.moves({ square: selected, verbose: true }).map((m) => m.to as string) : []), [game, selected]);

  // the piece that just moved slides in from where it was
  const slide = useRef(new Animated.Value(1)).current;
  const slideFrom = useRef<{ dx: number; dy: number } | null>(null);
  const lastKey = lastMove ? lastMove.join("") + fen : "";
  const prevKey = useRef(lastKey);
  if (prevKey.current !== lastKey) {
    prevKey.current = lastKey;
    const ms = ANIMATION_MS[settings.animation];
    if (lastMove && ms > 0 && !skipSlide.current && !still) {
      const a = place(lastMove[0], flipped);
      const b = place(lastMove[1], flipped);
      slideFrom.current = { dx: (a.col - b.col) * sq, dy: (a.row - b.row) * sq };
      slide.setValue(0);
      Animated.timing(slide, { toValue: 1, duration: ms + 40, useNativeDriver: true }).start();
    } else slideFrom.current = null;
    skipSlide.current = false;
  }

  function squareAt(x: number, y: number): Square | null {
    const col = Math.floor(x / sq);
    const row = Math.floor(y / sq);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    const f = flipped ? 7 - col : col;
    const r = flipped ? row : 7 - row;
    return `${FILES[f]}${r + 1}` as Square;
  }

  function tryMove(from: Square, to: Square): boolean {
    if (!game || !onMove) return false;
    if (!game.moves({ square: from, verbose: true }).some((m) => m.to === to)) return false;
    return onMove(from, to);
  }

  function ownPiece(s: Square | null) {
    if (!s || !game) return false;
    const p = game.get(s);
    return !!p && p.color === game.turn();
  }

  // refs so the responder (made once) always sees this render's values
  const live = useRef({ canMove, selected, targets, ownPiece, tryMove, squareAt });
  live.current = { canMove, selected, targets, ownPiece, tryMove, squareAt };
  // what was selected before this touch began: pressing a piece selects it at once (for the drag),
  // so a tap has to compare against the selection it started from
  const pressed = useRef<{ sq: Square | null; moved: boolean; prev: Square | null; prevTargets: string[] }>({ sq: null, moved: false, prev: null, prevTargets: [] });

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => live.current.canMove,
        onMoveShouldSetPanResponder: () => live.current.canMove,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e: GestureResponderEvent) => {
          const { locationX, locationY, pageX, pageY } = e.nativeEvent;
          origin.current = { x: pageX - locationX, y: pageY - locationY };
          const s0 = live.current.squareAt(locationX, locationY);
          pressed.current = { sq: s0, moved: false, prev: live.current.selected, prevTargets: live.current.targets };
          if (live.current.ownPiece(s0)) {
            setSelected(s0);
            setDrag(s0);
            dragXY.setValue({ x: locationX - sq / 2, y: locationY - sq / 2 });
          }
        },
        onPanResponderMove: (_e, g) => {
          if (Math.abs(g.dx) + Math.abs(g.dy) > 6) pressed.current.moved = true;
          dragXY.setValue({ x: g.moveX - origin.current.x - sq / 2, y: g.moveY - origin.current.y - sq * 0.9 });
        },
        onPanResponderRelease: (_e, g) => {
          const L = live.current;
          const start = pressed.current.sq;
          setDrag(null);
          if (pressed.current.moved && start && L.ownPiece(start)) {
            // a drag: drop where the finger is (lifted a little so the piece shows above it)
            const to = L.squareAt(g.moveX - origin.current.x, g.moveY - origin.current.y - sq * 0.4);
            if (to && to !== start) {
              skipSlide.current = true;
              const ok = L.tryMove(start, to);
              if (!ok) skipSlide.current = false;
              setSelected(null);
            }
            return;
          }
          // a tap: a legal square moves the selected piece, the selected piece again lets go of it,
          // another own piece takes over the selection, anything else clears it
          if (!start) return;
          const { prev, prevTargets } = pressed.current;
          if (prev && prev !== start && prevTargets.includes(start)) {
            L.tryMove(prev, start);
            setSelected(null);
          } else if (L.ownPiece(start)) setSelected(prev === start ? null : start);
          else setSelected(null);
        },
        onPanResponderTerminate: () => setDrag(null),
      }),
    [dragXY, sq],
  );

  const tint: Record<string, string[]> = {};
  const add = (s: string, c: string) => (tint[s] ??= []).push(c);
  if (lastMove && settings.lastMove) {
    add(lastMove[0], LAST_MOVE);
    add(lastMove[1], LAST_MOVE);
  }
  if (selected && !still) add(selected, SELECTED);
  if (highlights) for (const [k, v] of Object.entries(highlights)) add(k, v);
  const checkSq = game?.inCheck() ? game.board().flat().find((p) => p && p.type === "k" && p.color === game.turn())?.square : undefined;

  const squares = [];
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 8; col++) {
      const f = flipped ? 7 - col : col;
      const r = flipped ? row : 7 - row;
      const name = `${FILES[f]}${r + 1}`;
      const isLight = (f + r) % 2 === 1;
      squares.push(
        <View key={name} style={{ position: "absolute", left: col * sq, top: row * sq, width: sq, height: sq, backgroundColor: isLight ? light : dark }}>
          {tint[name]?.map((c, i) => <View key={i} style={[StyleSheet.absoluteFill, { backgroundColor: c }]} />)}
          {name === checkSq && <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(231,0,0,0.45)", borderRadius: sq / 2, transform: [{ scale: 0.95 }] }]} />}
          {settings.coordinates && !still && col === 0 && (
            <Text style={[st.coord, { top: 2, left: 3, fontSize: sq * 0.2, color: isLight ? dark : light }]}>{r + 1}</Text>
          )}
          {settings.coordinates && !still && row === 7 && (
            <Text style={[st.coord, { bottom: 1, right: 3, fontSize: sq * 0.2, color: isLight ? dark : light }]}>{FILES[f]}</Text>
          )}
        </View>,
      );
    }

  const dots =
    settings.moveDots && !still
      ? targets.map((t) => {
          const p = place(t, flipped);
          const capture = !!game?.get(t as Square);
          return (
            <View key={`d${t}`} pointerEvents="none" style={{ position: "absolute", left: p.col * sq, top: p.row * sq, width: sq, height: sq, alignItems: "center", justifyContent: "center" }}>
              {capture ? (
                <View style={{ width: sq * 0.92, height: sq * 0.92, borderRadius: sq, borderWidth: sq * 0.08, borderColor: "rgba(0,0,0,0.18)" }} />
              ) : (
                <View style={{ width: sq * 0.32, height: sq * 0.32, borderRadius: sq, backgroundColor: "rgba(0,0,0,0.18)" }} />
              )}
            </View>
          );
        })
      : null;

  const pieces = [];
  if (game)
    for (const rank of game.board())
      for (const p of rank) {
        if (!p) continue;
        const { col, row } = place(p.square, flipped);
        const code = (p.color === "w" ? "w" : "b") + p.type.toUpperCase();
        const moving = lastMove && p.square === lastMove[1] && slideFrom.current;
        const hidden = drag === p.square;
        const style = {
          position: "absolute" as const,
          left: col * sq,
          top: row * sq,
          width: sq,
          height: sq,
          opacity: hidden ? 0.35 : 1,
        };
        if (moving && slideFrom.current) {
          const { dx, dy } = slideFrom.current;
          pieces.push(
            <Animated.View
              key={p.square + code}
              pointerEvents="none"
              style={[
                style,
                {
                  transform: [
                    { translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [dx, 0] }) },
                    { translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [dy, 0] }) },
                  ],
                },
              ]}
            >
              <Piece code={code} size={sq} />
            </Animated.View>,
          );
        } else
          pieces.push(
            <View key={p.square + code} pointerEvents="none" style={style}>
              <Piece code={code} size={sq} />
            </View>,
          );
      }

  const dragCode = drag && game?.get(drag) ? (game.get(drag)!.color === "w" ? "w" : "b") + game.get(drag)!.type.toUpperCase() : null;

  return (
    <View style={[st.board, { width: size, height: size }]} {...(still ? {} : responder.panHandlers)}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {squares}
        {dots}
        {pieces}
        {arrows && arrows.length > 0 && <Arrows arrows={arrows} size={size} flipped={flipped} />}
      </View>
      {dragCode && (
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: sq * 1.25, height: sq * 1.25, transform: dragXY.getTranslateTransform() }}>
          <Piece code={dragCode} size={sq * 1.25} />
        </Animated.View>
      )}
    </View>
  );
}

function Arrows({ arrows, size, flipped }: { arrows: BoardArrow[]; size: number; flipped: boolean }) {
  const sq = size / 8;
  const c = (s: string) => {
    const p = place(s, flipped);
    return { x: (p.col + 0.5) * sq, y: (p.row + 0.5) * sq };
  };
  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      {arrows.map((a, i) => {
        const A = c(a.from);
        const B = c(a.to);
        const len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
        const ux = (B.x - A.x) / len;
        const uy = (B.y - A.y) / len;
        const head = sq * 0.45;
        const w = sq * 0.18;
        const tip = { x: B.x - ux * sq * 0.1, y: B.y - uy * sq * 0.1 };
        const base = { x: tip.x - ux * head, y: tip.y - uy * head };
        const pts = `${tip.x},${tip.y} ${base.x - uy * head * 0.6},${base.y + ux * head * 0.6} ${base.x + uy * head * 0.6},${base.y - ux * head * 0.6}`;
        return [
          <Line key={`l${i}`} x1={A.x} y1={A.y} x2={base.x} y2={base.y} stroke={a.color} strokeWidth={w} strokeLinecap="round" />,
          <Polygon key={`h${i}`} points={pts} fill={a.color} />,
        ];
      })}
    </Svg>
  );
}

const st = StyleSheet.create({
  board: { borderRadius: 6, overflow: "hidden", backgroundColor: "#000" },
  coord: { position: "absolute", fontWeight: "700" },
});
