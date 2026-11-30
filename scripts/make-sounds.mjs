// Writes the sound effects to assets/sounds/*.wav. They are the website's synthesized sounds
// (src/lib/sound.ts there: Web Audio oscillators), rendered offline with the same notes and timing.
// Run: node scripts/make-sounds.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const RATE = 44100;

function render(parts, length) {
  const buf = new Float32Array(Math.ceil(length * RATE));
  for (const p of parts) p(buf);
  return buf;
}

const wave = {
  sine: (ph) => Math.sin(2 * Math.PI * ph),
  square: (ph) => (ph % 1 < 0.5 ? 1 : -1),
  sawtooth: (ph) => 2 * (ph % 1) - 1,
  triangle: (ph) => 1 - 4 * Math.abs((ph % 1) - 0.5),
};

/** a wooden knock: a triangle wave sliding down an octave, low-passed, fading out fast */
const knock = (freq, dur, gain, delay = 0) => (buf) => {
  const start = Math.floor(delay * RATE);
  const n = Math.floor((dur + 0.02) * RATE);
  let ph = 0;
  let lp = 0;
  const cutoff = freq * 3;
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / RATE);
  for (let i = 0; i < n && start + i < buf.length; i++) {
    const t = i / RATE;
    const f = freq * Math.pow(0.5, Math.min(1, t / dur));
    ph += f / RATE;
    lp += a * (wave.triangle(ph) - lp);
    const env = gain * Math.pow(0.001 / gain, Math.min(1, t / dur));
    buf[start + i] += lp * env;
  }
};

/** a held note with a 20 ms attack and an exponential fade */
const tone = (freq, dur, delay = 0, type = "sine", gain = 0.15) => (buf) => {
  const start = Math.floor(delay * RATE);
  const n = Math.floor((dur + 0.05) * RATE);
  for (let i = 0; i < n && start + i < buf.length; i++) {
    const t = i / RATE;
    const env = t < 0.02 ? 0.0001 * Math.pow(gain / 0.0001, t / 0.02) : gain * Math.pow(0.0001 / gain, Math.min(1, (t - 0.02) / (dur - 0.02)));
    buf[start + i] += wave[type]((freq * i) / RATE) * env;
  }
};

const SOUNDS = {
  move: render([knock(320, 0.09, 0.5)], 0.15),
  capture: render([knock(260, 0.1, 0.6), knock(520, 0.06, 0.3, 0.03)], 0.18),
  check: render([knock(320, 0.08, 0.5), tone(880, 0.15, 0.05, "square", 0.05)], 0.26),
  success: render([523, 659, 784, 1047].map((f, i) => tone(f, 0.25, i * 0.09)), 0.62),
  wrong: render([tone(220, 0.18, 0, "sawtooth", 0.06), tone(185, 0.25, 0.12, "sawtooth", 0.06)], 0.45),
  notify: render([tone(660, 0.12)], 0.2),
};

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), i * 2);
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24);
  h.writeUInt32LE(RATE * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

mkdirSync("assets/sounds", { recursive: true });
for (const [name, s] of Object.entries(SOUNDS)) writeFileSync(`assets/sounds/${name}.wav`, wav(s));
console.log("wrote", Object.keys(SOUNDS).join(", "));
