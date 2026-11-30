// Where the app talks to: the same game server and website as peakchess.tech.
//   API_BASE   the PeakChess API (arena WebSocket at /ws), on Render
//   SITE_BASE  the website, which serves the practice puzzle and position banks (/data/*.json)
export const API_BASE = "https://chessmove-api.onrender.com";
export const SITE_BASE = "https://peakchess.tech";

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export function dataUrl(path: string): string {
  return `${SITE_BASE}${path}`;
}

/** WebSocket URL of the arena (/ws). */
export function arenaWsUrl(): string {
  return `${API_BASE.replace(/^http/, "ws")}/ws`;
}
