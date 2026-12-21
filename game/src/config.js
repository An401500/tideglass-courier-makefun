// Tideglass Courier — shared state, missions and tuning.
// A seaplane mail run over a teal archipelago: thread the lighthouse
// rings in order, skim the buoy gates, then splash down in the lit lane.

export const W = 1280, H = 720;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export function angDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
// Deterministic scatter so every flight (and every screenshot) agrees.
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export const MISSIONS = [
  {
    id: 1, name: "Morning Post", sub: "Six lighthouse rings over the home lagoon",
    rings: 6, wind: 0.25, fuel: 100, dusk: 0.0, spread: 520, alt: [90, 210],
    brief: "Thread every gold ring in order, then splash down in the lane.",
  },
  {
    id: 2, name: "Reef Runner", sub: "Low buoy gates between the coral heads",
    rings: 8, wind: 0.8, fuel: 88, dusk: 0.35, spread: 640, alt: [45, 130],
    brief: "Lower, tighter, gustier. The reef does not forgive a heavy hand.",
  },
  {
    id: 3, name: "Lantern Return", sub: "Dusk delivery, then a lantern-lit splashdown",
    rings: 5, wind: 0.5, fuel: 76, dusk: 1.0, spread: 580, alt: [80, 190],
    brief: "Five rings in the last light. Floats down before the lane, gently.",
  },
];

export const PAL = {
  ink: "#07303d", paper: "#fff6e3", gold: "#ffb63d", goldHi: "#ffe08a",
  teal: "#0e7c86", deep: "#075264", coral: "#ff6b4a", cream: "#fdf3d8",
  hud: "rgba(4,38,48,.72)", hudLine: "rgba(255,214,140,.55)",
};

export const S = {
  mode: "title",            // title | fly | paused | done | crashed
  mission: MISSIONS[0],
  t: 0, msg: "", msgT: 0, score: 0, best: 0,
  // aircraft
  x: 0, z: 0, alt: 150, heading: 0, pitch: 0, bank: 0,
  speed: 118, throttle: 0.62, vspeed: 0, fuel: 100, hull: 100,
  flaps: false, floats: false, boost: false, stall: false,
  ringIdx: 0, rings: [], islands: [], boats: [], clouds: [], birds: [],
  particles: [], splashes: [], landed: false, timeLeft: 0, shake: 0,
  windPhase: 0, muted: false, shot: null, endReason: "", grade: "",
  mouse: { down: false, x: W / 2, y: H / 2 },
  keys: {},
};

export function buildWorld(mission) {
  const r = rng(20261220 + mission.id * 977);
  S.rings = [];
  let x = 0, z = 900;
  for (let i = 0; i < mission.rings; i++) {
    x += (r() - 0.5) * mission.spread * 1.15;
    x = clamp(x, -950, 950);
    z += 1050 + r() * 650;
    const alt = mission.alt[0] + r() * (mission.alt[1] - mission.alt[0]);
    S.rings.push({ x, z, alt, r: 62 - Math.min(14, i * 2), done: false, buoy: mission.id === 2 && i % 2 === 1 });
  }
  // Splashdown lane beyond the last ring, roughly on the same heading.
  const last = S.rings[S.rings.length - 1];
  S.lane = { x: clamp(last.x * 0.55, -500, 500), z: last.z + 1750, len: 900, wid: 74 };
  S.islands = [];
  for (let i = 0; i < 46; i++) {
    const iz = -600 + r() * (S.lane.z + 2600);
    let ix = (r() - 0.5) * 5600;
    if (Math.abs(ix) < 780 && iz > -200 && iz < S.lane.z + 400) ix += ix < 0 ? -980 : 980;
    S.islands.push({
      x: ix, z: iz, rad: 180 + r() * 400, h: 26 + r() * 95,
      palms: 3 + Math.floor(r() * 7), houses: Math.floor(r() * 4),
      seed: r() * 1000, lighthouse: r() < 0.16,
    });
  }
  S.boats = [];
  for (let i = 0; i < 14; i++) {
    S.boats.push({ x: (r() - 0.5) * 4200, z: r() * S.lane.z, dir: r() * TAU, sp: 3 + r() * 6, hue: r() });
  }
  S.clouds = [];
  for (let i = 0; i < 34; i++) {
    S.clouds.push({ x: (r() - 0.5) * 7000, z: -800 + r() * (S.lane.z + 3000), alt: 330 + r() * 260, s: 0.7 + r() * 1.7, seed: r() * 100 });
  }
  S.birds = [];
  for (let i = 0; i < 9; i++) {
    S.birds.push({ x: (r() - 0.5) * 1800, z: 600 + r() * 5200, alt: 120 + r() * 150, ph: r() * TAU, dir: r() * TAU });
  }
  S.particles = []; S.splashes = [];
}

export function resetFlight(mission) {
  S.mission = mission;
  buildWorld(mission);
  S.x = 0; S.z = 0; S.alt = 165; S.heading = 0; S.pitch = 0; S.bank = 0;
  S.speed = 122; S.throttle = 0.64; S.vspeed = 0;
  S.fuel = mission.fuel; S.hull = 100;
  S.flaps = false; S.floats = false; S.boost = false; S.stall = false;
  S.ringIdx = 0; S.score = 0; S.landed = false; S.shake = 0;
  S.timeLeft = 150 + mission.rings * 26;
  S.endReason = ""; S.grade = "";
  say(mission.name + " — " + mission.brief, 4.2);
}

export function say(text, secs = 2.6) { S.msg = text; S.msgT = secs; }
export function nextRing() { return S.rings[S.ringIdx] || null; }
export function headingDeg() {
  return ((Math.round(S.heading * 180 / Math.PI) % 360) + 360) % 360;
}
