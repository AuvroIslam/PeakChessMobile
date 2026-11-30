// Sound effects: the website's synthesized sounds, pre-rendered to assets/sounds by
// scripts/make-sounds.mjs. Volume from Settings (lib/settings), like the website.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { getSettings } from "./settings";

const FILES = {
  move: require("../../assets/sounds/move.wav"),
  capture: require("../../assets/sounds/capture.wav"),
  check: require("../../assets/sounds/check.wav"),
  success: require("../../assets/sounds/success.wav"),
  wrong: require("../../assets/sounds/wrong.wav"),
  notify: require("../../assets/sounds/notify.wav"),
} as const;
type SoundName = keyof typeof FILES;

const players = new Map<SoundName, AudioPlayer>();
let ready = false;

function player(name: SoundName): AudioPlayer | null {
  try {
    if (!ready) {
      ready = true;
      // play alongside other apps' audio, and stay quiet when the phone is on silent
      void setAudioModeAsync({ playsInSilentMode: false, interruptionMode: "mixWithOthers" }).catch(() => undefined);
    }
    let p = players.get(name);
    if (!p) {
      p = createAudioPlayer(FILES[name]);
      players.set(name, p);
    }
    return p;
  } catch {
    return null;
  }
}

function play(name: SoundName) {
  const volume = getSettings().volume;
  if (volume <= 0) return;
  const p = player(name);
  if (!p) return;
  try {
    p.volume = volume;
    void p.seekTo(0).then(() => p.play());
  } catch {
    /* audio unavailable */
  }
}

export const sounds = {
  move: () => play("move"),
  capture: () => play("capture"),
  check: () => play("check"),
  success: () => play("success"),
  wrong: () => play("wrong"),
  notify: () => play("notify"),
};

export function playMoveSound(san: string) {
  if (san.includes("+") || san.includes("#")) sounds.check();
  else if (san.includes("x")) sounds.capture();
  else sounds.move();
}
