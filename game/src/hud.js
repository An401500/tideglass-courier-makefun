// HUD and screens: compass tape, speed/altitude tapes, brass gauges,
// minimap, mission card, title and debrief. Speed, altitude and heading
// stay on screen at all times while flying.
import { S, W, H, clamp, PAL, TAU, MISSIONS, nextRing, headingDeg } from "./config.js";

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PAL.hud;
  ctx.strokeStyle = PAL.hudLine; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.stroke();
}
function text(ctx, str, x, y, size, color = PAL.paper, align = "left", weight = 600, font = "Georgia, serif") {
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillText(str, x, y);
}

export function drawHUD(ctx) {
  if (S.mode === "title") return;
  drawCompass(ctx);
  drawTape(ctx, 26, "SPEED", Math.round(S.speed), "kt", S.speed, 40, 220, 62);
  drawTape(ctx, W - 118, "ALTITUDE", Math.round(S.alt * 3.28), "ft", S.alt, 0, 420, 0, 226, 222);
  drawGauges(ctx);
  drawMissionCard(ctx);
  drawMinimap(ctx);
  drawTargetArrow(ctx);
  // Centre reticle
  ctx.strokeStyle = "rgba(255,246,227,.75)"; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 26, H * 0.455); ctx.lineTo(W / 2 - 9, H * 0.455);
  ctx.moveTo(W / 2 + 9, H * 0.455); ctx.lineTo(W / 2 + 26, H * 0.455);
  ctx.moveTo(W / 2, H * 0.455 - 14); ctx.lineTo(W / 2, H * 0.455 - 6);
  ctx.stroke();
  ctx.fillStyle = PAL.goldHi;
  ctx.beginPath(); ctx.arc(W / 2, H * 0.455, 2.6, 0, TAU); ctx.fill();
  // Warnings
  const warns = [];
  if (S.stall) warns.push("STALL — nose down, add power");
  if (S.fuel < 18 && S.mode === "fly") warns.push("FUEL LOW");
  if (!nextRing() && !S.floats && S.mode === "fly") warns.push("FLOATS UP — press G before splashdown");
  if (S.alt < 34 && S.speed > 96 && S.mode === "fly") warns.push("TOO FAST FOR THE WATER");
  warns.forEach((wmsg, i) => {
    const blink = 0.65 + 0.35 * Math.sin(S.t * 7);
    panel(ctx, W / 2 - 235, 96 + i * 40, 470, 34, 9);
    text(ctx, wmsg, W / 2, 113 + i * 40, 17, `rgba(255,170,90,${blink})`, "center", 700);
  });
  if (S.msgT > 0 && S.msg) {
    ctx.globalAlpha = clamp(S.msgT, 0, 1);
    panel(ctx, W / 2 - 360, H - 158, 720, 40, 10);
    text(ctx, S.msg, W / 2, H - 138, 17.5, PAL.cream, "center", 600);
    ctx.globalAlpha = 1;
  }
  if (S.mode === "paused") {
    ctx.fillStyle = "rgba(3,28,38,.55)"; ctx.fillRect(0, 0, W, H);
    text(ctx, "PAUSED", W / 2, H / 2 - 30, 54, PAL.paper, "center", 700);
    text(ctx, "P resume · R restart · 1/2/3 mission · M mute", W / 2, H / 2 + 22, 19, PAL.goldHi, "center");
  }
}

function drawCompass(ctx) {
  const w = 460, x = W / 2 - w / 2, y = 18;
  panel(ctx, x, y, w, 52, 12);
  const hdg = headingDeg();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 6, y + 5, w - 92, 42, 9); ctx.clip();
  const pxPerDeg = 3.1;
  for (let base = Math.floor((hdg - 80) / 5) * 5; base <= hdg + 80; base += 5) {
    const d = base - hdg;
    const deg = ((base % 360) + 360) % 360;
    const px = W / 2 + d * pxPerDeg;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? PAL.goldHi : "rgba(255,246,227,.45)";
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath(); ctx.moveTo(px, y + 36); ctx.lineTo(px, y + (major ? 24 : 30)); ctx.stroke();
    if (major) {
      const label = { 0: "N", 90: "E", 180: "S", 270: "W" }[deg] || String(deg / 10).padStart(2, "0");
      text(ctx, label, px, y + 15, deg % 90 === 0 ? 17 : 13, deg % 90 === 0 ? PAL.goldHi : PAL.paper, "center", 700);
    }
  }
  // Bearing bug to the next ring / lane
  const tgt = nextRing() || S.lane;
  if (tgt) {
    const bearing = Math.atan2(tgt.x - S.x, tgt.z - S.z) * 180 / Math.PI;
    let rel = ((bearing - hdg + 540) % 360) - 180;
    const px = W / 2 + clamp(rel, -72, 72) * pxPerDeg;
    ctx.fillStyle = PAL.coral;
    ctx.beginPath(); ctx.moveTo(px, y + 47); ctx.lineTo(px - 7, y + 37); ctx.lineTo(px + 7, y + 37);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = PAL.gold;
  ctx.beginPath(); ctx.moveTo(W / 2, y + 52); ctx.lineTo(W / 2 - 8, y + 62); ctx.lineTo(W / 2 + 8, y + 62);
  ctx.closePath(); ctx.fill();
  text(ctx, String(hdg).padStart(3, "0") + "°", W / 2 + w / 2 - 44, y + 26, 19, PAL.goldHi, "center", 700);
}

function drawTape(ctx, x, label, value, unit, raw, lo, hi, dangerBelow, y = 118, h = 330) {
  const w = 92;
  panel(ctx, x, y, w, h, 12);
  text(ctx, label, x + w / 2, y + 22, 13, PAL.goldHi, "center", 700);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 8, y + 40, w - 16, h - 104, 8); ctx.clip();
  const span = hi - lo;
  const step = label === "SPEED" ? 20 : 60;
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
    const py = y + 40 + (h - 104) / 2 - ((v - raw) / span) * (h - 104) * 1.9;
    if (py < y + 34 || py > y + h - 58) continue;
    ctx.strokeStyle = dangerBelow && v <= dangerBelow ? "#ff7a5c" : "rgba(255,246,227,.55)";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 14, py); ctx.lineTo(x + 34, py); ctx.stroke();
    text(ctx, String(label === "SPEED" ? v : Math.round(v * 3.28 / 100) * 100), x + 62, py, 13.5, PAL.paper, "center", 600);
  }
  ctx.restore();
  // Value window
  ctx.fillStyle = "rgba(255,182,61,.92)";
  ctx.beginPath(); ctx.roundRect(x + 10, y + h - 56, w - 20, 42, 9); ctx.fill();
  text(ctx, String(value), x + w / 2 - 12, y + h - 35, 24, "#3a2403", "center", 800);
  text(ctx, unit, x + w - 24, y + h - 33, 13, "#3a2403", "center", 700);
}

function gauge(ctx, cx, cy, r, frac, label, value, danger) {
  ctx.fillStyle = "rgba(6,44,56,.88)";
  ctx.strokeStyle = "#c9a86a"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i % 5 === 0 ? PAL.goldHi : "rgba(255,246,227,.5)";
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.80, cy + Math.sin(a) * r * 0.80);
    ctx.lineTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = danger ? "#ff7a5c" : PAL.gold;
  ctx.lineWidth = 3.4; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * r * 0.74, cy + Math.sin(a) * r * 0.74); ctx.stroke();
  ctx.fillStyle = "#c9a86a";
  ctx.beginPath(); ctx.arc(cx, cy, 4.4, 0, TAU); ctx.fill();
  text(ctx, label, cx, cy + r * 0.52, 11.5, PAL.goldHi, "center", 700);
  text(ctx, value, cx, cy - r * 0.44, 15, PAL.paper, "center", 700);
}

function drawGauges(ctx) {
  const y = H - 88;
  panel(ctx, W / 2 - 318, y - 62, 636, 140, 16);
  gauge(ctx, W / 2 - 248, y, 52, S.speed / 220, "AIRSPEED", Math.round(S.speed) + " kt", S.speed < 62);
  gauge(ctx, W / 2 - 124, y, 52, S.alt / 420, "ALTIMETER", Math.round(S.alt * 3.28) + " ft", S.alt < 30);
  gauge(ctx, W / 2, y, 52, S.throttle, "THROTTLE", Math.round(S.throttle * 100) + "%", false);
  gauge(ctx, W / 2 + 124, y, 52, S.fuel / 100, "FUEL", Math.round(S.fuel) + "%", S.fuel < 18);
  gauge(ctx, W / 2 + 248, y, 52, (S.vspeed + 900) / 1800, "VERT SPEED", (S.vspeed >= 0 ? "+" : "") + Math.round(S.vspeed), S.vspeed < -620);
  // Config lamps
  const lamps = [
    ["FLAPS", S.flaps], ["FLOATS", S.floats], ["BOOST", S.boost],
  ];
  lamps.forEach(([name, on], i) => {
    const lx = W / 2 - 92 + i * 92, ly = y + 52;
    ctx.fillStyle = on ? "rgba(255,182,61,.95)" : "rgba(255,246,227,.14)";
    ctx.beginPath(); ctx.roundRect(lx - 40, ly - 11, 80, 22, 7); ctx.fill();
    text(ctx, name, lx, ly + 1, 12, on ? "#3a2403" : "rgba(255,246,227,.55)", "center", 800);
  });
}

function drawMissionCard(ctx) {
  panel(ctx, 26, 18, 300, 86, 12);
  text(ctx, S.mission.name.toUpperCase(), 44, 40, 19, PAL.paper, "left", 700);
  const total = S.rings.length;
  text(ctx, `Rings ${Math.min(S.ringIdx, total)} / ${total}`, 44, 66, 16, PAL.goldHi, "left", 700);
  // Ring pips
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = S.rings[i].done ? "#5fd68a" : i === S.ringIdx ? PAL.gold : "rgba(255,246,227,.30)";
    ctx.beginPath(); ctx.arc(158 + i * 20, 66, i === S.ringIdx ? 7.5 : 5.5, 0, TAU); ctx.fill();
  }
  const mins = Math.max(0, Math.floor(S.timeLeft / 60));
  const secs = Math.max(0, Math.floor(S.timeLeft % 60));
  text(ctx, `Score ${S.score}   ·   ${mins}:${String(secs).padStart(2, "0")}`, 44, 90, 15.5,
    S.timeLeft < 30 ? "#ff9a7a" : PAL.paper, "left", 600);
}

function drawMinimap(ctx) {
  const w = 196, h = 196, x = W - w - 26, y = 18;
  panel(ctx, x, y, w, h, 12);
  text(ctx, "CHART", x + 16, y + 18, 12.5, PAL.goldHi, "left", 700);
  const scale = (h - 44) / (S.lane.z + S.lane.len + 500);
  const mx = wx => x + w / 2 + wx * scale * 1.5;
  const mz = wz => y + h - 16 - wz * scale;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 7, y + 28, w - 14, h - 36, 9); ctx.clip();
  ctx.fillStyle = "rgba(14,110,128,.55)"; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "rgba(242,212,146,.85)";
  for (const isl of S.islands) {
    ctx.beginPath();
    ctx.ellipse(mx(isl.x), mz(isl.z), Math.max(2, isl.rad * scale * 1.5), Math.max(1.4, isl.rad * scale), 0, 0, TAU);
    ctx.fill();
  }
  // Course line
  ctx.strokeStyle = "rgba(255,224,138,.65)"; ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 5]); ctx.beginPath();
  ctx.moveTo(mx(0), mz(0));
  for (const ring of S.rings) ctx.lineTo(mx(ring.x), mz(ring.z));
  ctx.lineTo(mx(S.lane.x), mz(S.lane.z + S.lane.len / 2));
  ctx.stroke(); ctx.setLineDash([]);
  S.rings.forEach((ring, i) => {
    ctx.fillStyle = ring.done ? "#5fd68a" : i === S.ringIdx ? PAL.gold : "rgba(255,246,227,.65)";
    ctx.beginPath(); ctx.arc(mx(ring.x), mz(ring.z), i === S.ringIdx ? 6 : 4, 0, TAU); ctx.fill();
  });
  ctx.strokeStyle = PAL.goldHi; ctx.lineWidth = 2.4;
  ctx.strokeRect(mx(S.lane.x - S.lane.wid), mz(S.lane.z + S.lane.len),
    S.lane.wid * 2 * scale * 1.5, S.lane.len * scale);
  // Plane wedge
  ctx.save();
  ctx.translate(mx(S.x), mz(S.z)); ctx.rotate(S.heading);
  ctx.fillStyle = "#fff8e6";
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.4); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawTargetArrow(ctx) {
  const tgt = nextRing() || S.lane;
  if (!tgt || S.mode !== "fly") return;
  const dx = tgt.x - S.x, dz = tgt.z - S.z;
  const dist = Math.hypot(dx, dz);
  let rel = Math.atan2(dx, dz) - S.heading;
  while (rel > Math.PI) rel -= TAU;
  while (rel < -Math.PI) rel += TAU;
  const label = nextRing() ? `Ring ${S.ringIdx + 1}` : "Splashdown lane";
  panel(ctx, W / 2 - 118, H - 196, 236, 34, 9);
  ctx.save();
  ctx.translate(W / 2 - 88, H - 179); ctx.rotate(rel);
  ctx.fillStyle = PAL.gold;
  ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 3); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, `${label} · ${(dist / 1000).toFixed(1)} km`, W / 2 + 14, H - 178, 16, PAL.paper, "center", 700);
}

export function drawTitle(ctx) {
  // Gradient scrim so the archipelago still shows behind the card.
  const scrim = ctx.createLinearGradient(0, 0, 0, H);
  scrim.addColorStop(0, "rgba(3,32,44,.30)");
  scrim.addColorStop(0.55, "rgba(3,32,44,.08)");
  scrim.addColorStop(1, "rgba(3,32,44,.52)");
  ctx.fillStyle = scrim; ctx.fillRect(0, 0, W, H);
  text(ctx, "TIDEGLASS COURIER", W / 2, 104, 66, "#fff8e6", "center", 800);
  text(ctx, "an island mail flight · thread the lighthouse rings, splash down in the lane",
    W / 2, 148, 20, PAL.goldHi, "center", 600);
  // Mission cards
  MISSIONS.forEach((m, i) => {
    const x = W / 2 - 462 + i * 318, y = 196, w = 292, h = 168;
    const sel = S.mission.id === m.id;
    ctx.fillStyle = sel ? "rgba(255,182,61,.94)" : "rgba(4,38,48,.78)";
    ctx.strokeStyle = sel ? "#fff3cf" : PAL.hudLine; ctx.lineWidth = sel ? 3 : 1.6;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill(); ctx.stroke();
    const ink = sel ? "#3a2403" : PAL.paper;
    const sub = sel ? "#6b4a12" : "rgba(255,246,227,.78)";
    text(ctx, `MISSION ${m.id}`, x + 24, y + 30, 14, sel ? "#8a5a10" : PAL.goldHi, "left", 800);
    text(ctx, m.name, x + 24, y + 62, 29, ink, "left", 800);
    wrapText(ctx, m.sub, x + 24, y + 96, w - 48, 19, sub);
    text(ctx, `${m.rings} rings · fuel ${m.fuel}%`, x + 24, y + h - 26, 15, sub, "left", 700);
  });
  panel(ctx, W / 2 - 462, 392, 924, 150, 16);
  const lines = [
    ["Arrows / WASD", "bank, climb, dive"],
    ["Shift / Ctrl", "throttle up / down"],
    ["Mouse hold", "steer toward the pointer"],
    ["F flaps · G floats · Space boost", "slow down, splash down, hurry up"],
    ["1 / 2 / 3 mission · P pause · R restart · M mute", ""],
  ];
  lines.forEach(([k, v], i) => {
    text(ctx, k, W / 2 - 430, 420 + i * 26, 17, PAL.goldHi, "left", 700);
    text(ctx, v, W / 2 - 30, 420 + i * 26, 17, PAL.paper, "left", 500);
  });
  const pulse = 0.82 + 0.18 * Math.sin(S.t * 3.4);
  ctx.fillStyle = `rgba(255,107,74,${pulse})`;
  ctx.beginPath(); ctx.roundRect(W / 2 - 190, 566, 380, 58, 16); ctx.fill();
  text(ctx, "PRESS ENTER TO FLY", W / 2, 596, 24, "#fff8e6", "center", 800);
  text(ctx, `Speed, altitude and heading stay on the HUD · best score ${S.best}`,
    W / 2, 656, 16, "rgba(255,246,227,.85)", "center", 500);
}

function wrapText(ctx, str, x, y, maxW, size, color) {
  ctx.font = `500 ${size}px Georgia, serif`;
  const words = str.split(" ");
  let line = "", ly = y;
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      text(ctx, line, x, ly, size, color, "left", 500);
      line = word; ly += size + 5;
    } else line = trial;
  }
  if (line) text(ctx, line, x, ly, size, color, "left", 500);
}

export function drawEnd(ctx) {
  ctx.fillStyle = "rgba(3,28,38,.58)"; ctx.fillRect(0, 0, W, H);
  const won = S.mode === "done";
  panel(ctx, W / 2 - 330, 150, 660, 400, 20);
  text(ctx, won ? "MAIL DELIVERED" : "FLIGHT OVER", W / 2, 212, 46, won ? PAL.goldHi : "#ff9a7a", "center", 800);
  wrapText(ctx, S.endReason, W / 2 - 270, 258, 540, 19, PAL.paper);
  const rows = [
    ["Mission", S.mission.name],
    ["Rings threaded", `${S.rings.filter(r => r.done).length} / ${S.rings.length}`],
    ["Hull", `${Math.round(S.hull)}%`],
    ["Fuel remaining", `${Math.round(S.fuel)}%`],
    ["Score", String(S.score)],
    ["Grade", S.grade || "—"],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, W / 2 - 250, 330 + i * 34, 18, "rgba(255,246,227,.75)", "left", 500);
    text(ctx, v, W / 2 + 250, 330 + i * 34, 19, PAL.paper, "right", 700);
  });
  const pulse = 0.82 + 0.18 * Math.sin(S.t * 3.4);
  ctx.fillStyle = `rgba(255,107,74,${pulse})`;
  ctx.beginPath(); ctx.roundRect(W / 2 - 210, 570, 420, 54, 15); ctx.fill();
  text(ctx, "ENTER — FLY AGAIN", W / 2, 598, 22, "#fff8e6", "center", 800);
}
