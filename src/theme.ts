// The website's design tokens (src/styles/core.css ":root" there, "Scoresheet"), for React Native.
export const C = {
  hall: "#161513", // the page
  table: "#23211e", // cards and panels
  ink: "#211f1c",
  sheet: "#ebecd0",
  chalk: "#f1efe8",
  green: "#81b64c",
  red: "#ff5a47",
  pencil: "#a8a293",
  chalk2: "#d9d5cb",
  rule: "#393632",
  ruleStrong: "#7a7468",
  hover: "#2e2c28",
  draw: "#8a857a",
  greenEdge: "#45753c",
  greenWash: "rgba(129, 182, 76, 0.12)",
  boardDark: "#739552",
  raised: "#35322e",
  raisedHover: "#423f3a",
  inset: "#1a1917",
  disabledText: "#6f6a61",
  brand: "#1e3619",
  brand2: "#2a4d22",
  brandText: "#e4f1d5",
  brandMuted: "#a7c78c",
  gold: "#f7c631",
  creamMuted: "#5d6150",
} as const;

export const R = {
  plate: 16,
  card: 20,
  ctl: 11,
  mark: 6,
} as const;

export const FS = {
  meta: 13,
  body: 14,
  strong: 15,
  h3: 17,
  h2: 20,
  h1: 30,
} as const;

/** "Bricolage Grotesque" for headings and big numbers (loaded in App.tsx); body text is Roboto. */
export const F = {
  display: "BricolageGrotesque_800ExtraBold",
  displayBold: "BricolageGrotesque_700Bold",
} as const;

/** Screen padding at phone width (the website's 16px side gutter). */
export const PAD = 16;
