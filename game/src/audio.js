// Procedural audio: a puttering radial engine, wind, chimes and splashes.
// Everything is synthesised with WebAudio — no files, no network.
import { S, clamp } from "./config.js";

let ctx = null, engine = null, engineGain = null, windGain = null, master = null;

export function ensureAudio() {
  if (ctx || S.shot) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = S.muted ? 0 : 0.55;
    master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    engineGain = ctx.createGain(); engineGain.gain.value = 0.0;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420;
    engine = [ctx.createOscillator(), ctx.createOscillator()];
    engine[0].type = "sawtooth"; engine[1].type = "square";
    engine[0].frequency.value = 58; engine[1].frequency.value = 87;
    const g2 = ctx.createGain(); g2.gain.value = 0.4;
    engine[0].connect(lp); engine[1].connect(g2); g2.connect(lp);
    lp.connect(engineGain); engineGain.connect(master);
    engine.forEach(o => o.start());
    // Wind: filtered noise, loudness follows airspeed.
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(bp); bp.connect(windGain); windGain.connect(master);
    noise.start();
  } catch (e) { ctx = null; }
}

export function audioFrame() {
  if (!ctx) return;
  const flying = S.mode === "fly";
  const rpm = 46 + S.throttle * 74 + (S.boost ? 26 : 0);
  engine[0].frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
  engine[1].frequency.setTargetAtTime(rpm * 1.5 + 3, ctx.currentTime, 0.08);
  engineGain.gain.setTargetAtTime(flying ? 0.05 + S.throttle * 0.075 : 0, ctx.currentTime, 0.15);
  windGain.gain.setTargetAtTime(flying ? clamp((S.speed - 70) / 900, 0, 0.16) : 0, ctx.currentTime, 0.2);
  if (master) master.gain.value = S.muted ? 0 : 0.55;
}

function tone(freq, t0, dur, type = "sine", vol = 0.16) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, ctx.currentTime + t0);
  g.gain.linearRampToValueAtTime(vol, ctx.currentTime + t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t0 + dur);
  o.connect(g); g.connect(master);
  o.start(ctx.currentTime + t0); o.stop(ctx.currentTime + t0 + dur + 0.05);
}

export const sfx = {
  ring() { tone(880, 0, 0.35); tone(1318, 0.09, 0.45); tone(1760, 0.18, 0.5, "sine", 0.1); },
  buoy() { tone(659, 0, 0.3, "triangle", 0.18); tone(988, 0.1, 0.4, "triangle", 0.14); },
  warn() { tone(220, 0, 0.22, "square", 0.07); tone(220, 0.28, 0.22, "square", 0.07); },
  thud() { tone(64, 0, 0.4, "sine", 0.3); tone(48, 0.05, 0.5, "triangle", 0.22); },
  splash() {
    if (!ctx) return;
    const len = ctx.sampleRate * 0.7, buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900;
    const g = ctx.createGain(); g.gain.value = 0.25;
    src.connect(lp); lp.connect(g); g.connect(master); src.start();
  },
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.14, 0.6, "triangle", 0.16)); },
  click() { tone(1200, 0, 0.07, "triangle", 0.08); },
};
