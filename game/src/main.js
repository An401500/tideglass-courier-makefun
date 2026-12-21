// Tideglass Courier — flight model, input, mission logic and the loop.
import { S, W, H, clamp, lerp, TAU, MISSIONS, resetFlight, say, nextRing } from "./config.js";
import { drawWorld } from "./render.js";
import { drawHUD, drawTitle, drawEnd } from "./hud.js";
import { ensureAudio, audioFrame, sfx } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

// Screenshot scenes: ?shot=cover|title|reef|landing freezes a composed
// frame of the real game (used for the entry screenshots).
const params = new URLSearchParams(location.search);
S.shot = params.get("shot");

function startMission(m) {
  resetFlight(m);
  S.mode = "fly";
  ensureAudio();
}

function setupShot(name) {
  if (name === "title") {
    resetFlight(MISSIONS[0]);
    S.mode = "title"; S.alt = 190; S.z = 420; S.speed = 128;
  } else if (name === "reef") {
    resetFlight(MISSIONS[1]);
    S.mode = "fly";
    const ring = S.rings[1];
    S.ringIdx = 1; S.rings[0].done = true; S.score = 320;
    S.x = ring.x - 90; S.z = ring.z - 780; S.alt = ring.alt + 16;
    S.heading = Math.atan2(ring.x - S.x, ring.z - S.z);
    S.speed = 104; S.bank = -0.34; S.pitch = 0.05; S.flaps = true;
    S.fuel = 71; S.timeLeft = 168;
  } else if (name === "landing") {
    resetFlight(MISSIONS[2]);
    S.mode = "fly";
    S.rings.forEach(r => { r.done = true; });
    S.ringIdx = S.rings.length; S.score = 1540;
    S.x = S.lane.x - 46; S.z = S.lane.z - 760; S.alt = 58;
    S.heading = Math.atan2(S.lane.x - S.x, S.lane.z - S.z);
    S.speed = 82; S.bank = 0.10; S.pitch = -0.06;
    S.flaps = true; S.floats = true; S.throttle = 0.34; S.fuel = 38;
    S.timeLeft = 74;
  } else { // cover
    resetFlight(MISSIONS[0]);
    S.mode = "fly";
    const ring = S.rings[0];
    S.x = ring.x - 150; S.z = ring.z - 860; S.alt = ring.alt + 26;
    S.heading = Math.atan2(ring.x - S.x, ring.z - S.z);
    S.speed = 126; S.bank = 0.30; S.pitch = 0.07; S.score = 0;
    S.fuel = 93; S.timeLeft = 286;
  }
  S.msgT = 0;
}

// ---------- input ----------
addEventListener("keydown", e => {
  const k = e.key.toLowerCase();
  S.keys[k] = true;
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
  ensureAudio();
  if (k === "m") { S.muted = !S.muted; say(S.muted ? "Sound off" : "Sound on", 1.4); }
  if (k >= "1" && k <= "3") {
    const m = MISSIONS[Number(k) - 1];
    if (S.mode === "title") { S.mission = m; resetFlight(m); S.mode = "title"; sfx.click(); }
    else startMission(m);
  }
  if (k === "enter") {
    if (S.mode === "title" || S.mode === "done" || S.mode === "crashed") startMission(S.mission);
  }
  if (k === "p" && (S.mode === "fly" || S.mode === "paused")) {
    S.mode = S.mode === "fly" ? "paused" : "fly";
  }
  if (k === "r" && S.mode !== "title") startMission(S.mission);
  if (S.mode === "fly") {
    if (k === "f") { S.flaps = !S.flaps; say(S.flaps ? "Flaps down — slower, steadier" : "Flaps up", 1.6); sfx.click(); }
    if (k === "g") { S.floats = !S.floats; say(S.floats ? "Floats ready for splashdown" : "Floats tucked away", 1.6); sfx.click(); }
  }
});
addEventListener("keyup", e => { S.keys[e.key.toLowerCase()] = false; });

function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener("pointerdown", e => {
  ensureAudio();
  const p = pointerPos(e);
  S.mouse = { down: true, x: p.x, y: p.y };
  if (S.mode === "title") {
    // Mission cards + fly button are clickable too.
    MISSIONS.forEach((m, i) => {
      const x = W / 2 - 462 + i * 318;
      if (p.x > x && p.x < x + 292 && p.y > 196 && p.y < 364) {
        S.mission = m; resetFlight(m); S.mode = "title"; sfx.click();
      }
    });
    if (p.x > W / 2 - 190 && p.x < W / 2 + 190 && p.y > 566 && p.y < 624) startMission(S.mission);
  } else if (S.mode === "done" || S.mode === "crashed") {
    if (p.y > 560) startMission(S.mission);
  }
});
canvas.addEventListener("pointermove", e => {
  const p = pointerPos(e);
  S.mouse.x = p.x; S.mouse.y = p.y;
});
addEventListener("pointerup", () => { S.mouse.down = false; });

// ---------- flight model ----------
function step(dt) {
  S.t += dt;
  if (S.msgT > 0) S.msgT -= dt;
  for (const b of S.boats) {
    b.x += Math.sin(b.dir) * b.sp * dt;
    b.z += Math.cos(b.dir) * b.sp * dt;
  }
  for (const b of S.birds) {
    b.x += Math.sin(b.dir) * 26 * dt;
    b.z += Math.cos(b.dir) * 26 * dt;
    b.alt += Math.sin(S.t * 1.3 + b.ph) * 6 * dt;
  }
  S.particles = S.particles.filter(p => (p.life -= dt * 0.8) > 0);
  for (const p of S.particles) { p.alt += p.vy * dt; p.x += p.vx * dt; p.z += p.vz * dt; }
  S.splashes = S.splashes.filter(sp => (sp.life -= dt * 0.55) > 0);
  for (const sp of S.splashes) sp.r += 46 * dt;
  if (S.mode !== "fly") return;

  const k = S.keys;
  let bankIn = 0, pitchIn = 0;
  if (k["arrowleft"] || k["a"]) bankIn -= 1;
  if (k["arrowright"] || k["d"]) bankIn += 1;
  if (k["arrowup"] || k["w"]) pitchIn += 1;
  if (k["arrowdown"] || k["s"]) pitchIn -= 1;
  if (S.mouse.down) {
    bankIn += clamp((S.mouse.x - W / 2) / 300, -1, 1);
    pitchIn += clamp((H * 0.45 - S.mouse.y) / 240, -1, 1);
  }
  if (k["shift"]) S.throttle = clamp(S.throttle + dt * 0.55, 0, 1);
  if (k["control"]) S.throttle = clamp(S.throttle - dt * 0.55, 0, 1);
  S.boost = !!k[" "] && S.fuel > 1;

  // Wind gusts push the nose around, stronger on Reef Runner.
  S.windPhase += dt;
  const gust = Math.sin(S.windPhase * 0.9) * 0.5 + Math.sin(S.windPhase * 2.3) * 0.3;
  const windBank = gust * 0.10 * S.mission.wind;

  const targetBank = clamp(bankIn, -1, 1) * 0.92 + windBank;
  S.bank = lerp(S.bank, targetBank, 1 - Math.exp(-dt * 3.4));
  const targetPitch = clamp(pitchIn, -1, 1) * 0.42;
  S.pitch = lerp(S.pitch, targetPitch, 1 - Math.exp(-dt * 2.6));

  // Speed: throttle and boost push, climb and drag bleed, flaps cap it.
  const drag = 0.0105 * S.speed + (S.flaps ? 9 : 0) + (S.floats ? 3.5 : 0);
  const thrust = S.throttle * 96 + (S.boost ? 58 : 0);
  S.speed += (thrust - drag - Math.sin(S.pitch) * 118) * dt * 0.62;
  S.speed = clamp(S.speed, 28, 218);

  const stallSpeed = S.flaps ? 54 : 66;
  S.stall = S.speed < stallSpeed;
  if (S.stall) S.pitch = lerp(S.pitch, -0.30, dt * 1.6);

  S.heading += Math.sin(S.bank) * (S.speed / 118) * 0.52 * dt;
  const climb = Math.sin(S.pitch) * S.speed * 2.55 - (S.stall ? 260 : 0);
  S.vspeed = lerp(S.vspeed, climb, 1 - Math.exp(-dt * 2.2));
  S.alt += (S.vspeed / 60) * dt * 3.4;
  const groundSpeed = S.speed * 2.35 * Math.cos(S.pitch);
  S.x += Math.sin(S.heading) * groundSpeed * dt;
  S.z += Math.cos(S.heading) * groundSpeed * dt;
  S.alt = Math.min(S.alt, 460);

  // Fuel burn
  S.fuel -= dt * (0.30 + S.throttle * 0.62 + (S.boost ? 1.5 : 0));
  if (S.fuel <= 0) { S.fuel = 0; S.throttle = Math.min(S.throttle, 0.08); }

  // Timer
  S.timeLeft -= dt;
  if (S.timeLeft <= 0) return finish(false, "Out of daylight — the harbour lamps came on without you.");

  // Ring threading: crossing the ring plane inside the rim counts.
  const ring = nextRing();
  if (ring) {
    const dx = ring.x - S.x, dz = ring.z - S.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 150) {
      const lateral = Math.abs(dx * Math.cos(S.heading) - dz * Math.sin(S.heading));
      const vertical = Math.abs(S.alt - ring.alt);
      if (dist < 92 && lateral < ring.r * 1.25 && vertical < ring.r * 0.95) {
        ring.done = true;
        S.ringIdx++;
        const centred = 1 - clamp(Math.hypot(lateral, vertical) / ring.r, 0, 1);
        const gained = Math.round(220 + centred * 260 + S.speed * 0.8);
        S.score += gained;
        burst(ring.x, ring.z, ring.alt);
        if (ring.buoy) sfx.buoy(); else sfx.ring();
        if (nextRing()) say(`Ring ${S.ringIdx} threaded — +${gained}. Next ring ahead.`, 2.4);
        else say(`All rings threaded — +${gained}. Floats down (G), splash into the lane.`, 3.6);
      } else if (dist < 60 && vertical >= ring.r * 0.95) {
        say("So close — match the ring's height as you pass through.", 2.2);
      }
    }
    // Flew well past it: nudge, don't punish.
    if (dz * Math.cos(S.heading) + dx * Math.sin(S.heading) < -420) {
      say("That ring is behind you — bank around and line it up again.", 2.6);
    }
  }

  // Island collision: skimming a mound costs hull.
  for (const isl of S.islands) {
    const d = Math.hypot(isl.x - S.x, isl.z - S.z);
    if (d < isl.rad * 0.72 && S.alt < isl.h * 0.85 + 14) {
      S.hull -= 26; S.shake = 1; S.alt = isl.h + 42; S.pitch = 0.22;
      sfx.thud();
      say("You clipped the palms! Hull " + Math.round(S.hull) + "%.", 2.6);
      if (S.hull <= 0) return finish(false, "The old girl came down in the palms. The mail got wet, nobody got hurt.");
      break;
    }
  }

  // Water contact
  if (S.alt <= 3) {
    const inLane = !nextRing() &&
      Math.abs(S.x - S.lane.x) < S.lane.wid &&
      S.z > S.lane.z - 60 && S.z < S.lane.z + S.lane.len;
    const gentle = S.speed < 96 && S.vspeed > -520;
    if (inLane && S.floats && gentle) {
      S.landed = true;
      splash(S.x, S.z, 7);
      sfx.splash();
      const timeBonus = Math.round(Math.max(0, S.timeLeft) * 4);
      const hullBonus = Math.round(S.hull * 3);
      const fuelBonus = Math.round(S.fuel * 2);
      S.score += 600 + timeBonus + hullBonus + fuelBonus;
      return finish(true,
        `A clean splashdown between the lantern buoys. Landing +600, daylight +${timeBonus}, hull +${hullBonus}, fuel +${fuelBonus}.`);
    }
    if (inLane && !S.floats) {
      S.hull -= 34; S.shake = 1; S.alt = 26; S.pitch = 0.18; S.speed *= 0.82;
      sfx.thud(); splash(S.x, S.z, 5);
      say("Belly-flop! Press G for floats, then come around again.", 3);
      if (S.hull <= 0) return finish(false, "One belly-flop too many — she settled into the lagoon.");
    } else if (inLane && !gentle) {
      S.hull -= 24; S.shake = 1; S.alt = 30; S.pitch = 0.16; S.speed *= 0.8;
      sfx.thud(); splash(S.x, S.z, 6);
      say("Too hot and heavy — flaps (F), throttle back, sink under 96 kt.", 3);
      if (S.hull <= 0) return finish(false, "She porpoised once too often and nosed in.");
    } else {
      // Open-water ditching away from the lane.
      if (S.speed < 88 && S.floats) {
        splash(S.x, S.z, 5); sfx.splash();
        return finish(false, nextRing()
          ? "You set her down on open water with mail still aboard. Rings first, then the lane."
          : "Down safely, but outside the lantern lane — the harbour boat had to come and fetch you.");
      }
      S.hull -= 30; S.shake = 1; S.alt = 28; S.pitch = 0.2; S.speed *= 0.84;
      sfx.thud(); splash(S.x, S.z, 6);
      say("Skipped off a wave crest! Floats (G) and slower, or stay airborne.", 2.8);
      if (S.hull <= 0) return finish(false, "The lagoon won that round.");
    }
  }
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 2.4);
}

function burst(x, z, alt) {
  const colors = ["#ffb63d", "#ffe08a", "#ff6b4a", "#7fe7c4", "#fff6e3"];
  for (let i = 0; i < 42; i++) {
    const a = Math.random() * TAU, sp = 26 + Math.random() * 74;
    S.particles.push({
      x, z, alt, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp,
      vy: (Math.random() - 0.35) * 66, r: 3 + Math.random() * 5,
      life: 0.7 + Math.random() * 0.7, color: colors[i % colors.length],
    });
  }
}
function splash(x, z, n) {
  for (let i = 0; i < n; i++) {
    S.splashes.push({ x: x + (Math.random() - 0.5) * 60, z: z + (Math.random() - 0.5) * 90, r: 16 + i * 12, life: 1 });
  }
  burst(x, z, 8);
}

function finish(won, reason) {
  S.mode = won ? "done" : "crashed";
  S.endReason = reason;
  S.best = Math.max(S.best, S.score);
  const total = S.rings.length, got = S.rings.filter(r => r.done).length;
  S.grade = !won ? (got === total ? "C — so close" : got > total / 2 ? "D" : "—")
    : S.hull > 92 && S.fuel > 30 ? "S — harbour legend"
    : S.hull > 75 ? "A — postmaster proud"
    : S.hull > 45 ? "B — mail delivered" : "C — delivered, dented";
  if (won) sfx.fanfare(); else sfx.thud();
}

// ---------- boot + loop ----------
resetFlight(MISSIONS[0]);
S.mode = "title";
if (S.shot) setupShot(S.shot);

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!S.shot) step(dt);
  else S.t += dt * 0.35; // gentle life in frozen screenshot scenes
  audioFrame();
  ctx.save();
  if (S.shake > 0) {
    ctx.translate((Math.random() - 0.5) * S.shake * 15, (Math.random() - 0.5) * S.shake * 11);
  }
  drawWorld(ctx);
  ctx.restore();
  drawHUD(ctx);
  if (S.mode === "title") drawTitle(ctx);
  if (S.mode === "done" || S.mode === "crashed") drawEnd(ctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
