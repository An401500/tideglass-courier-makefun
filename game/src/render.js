// Rendering: a painterly pseudo-3D chase view. Ocean, islands, rings,
// boats and the splashdown lane are projected from world coordinates;
// the seaplane, sky and light are drawn in code. No image assets.
import { S, W, H, clamp, lerp, PAL, TAU, rng, nextRing } from "./config.js";

const F = 780; // focal length in pixels

export function project(x, z, alt) {
  const rx = x - S.x, rz = z - S.z;
  const sh = Math.sin(S.heading), ch = Math.cos(S.heading);
  const fwd = rx * sh + rz * ch;
  const lat = rx * ch - rz * sh;
  if (fwd < 24) return null;
  return {
    x: W / 2 + (lat / fwd) * F,
    y: horizonY() - ((alt - S.alt) / fwd) * F,
    fwd, scale: F / fwd,
  };
}
export function horizonY() { return H * 0.455 + S.pitch * 300; }

function skyColors() {
  const d = S.mission.dusk;
  const mix = (a, b) => a.map((v, i) => Math.round(lerp(v, b[i], d)));
  const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;
  return {
    top: css(mix([64, 164, 205], [38, 44, 92])),
    mid: css(mix([168, 224, 232], [214, 110, 92])),
    low: css(mix([255, 238, 196], [255, 166, 96])),
    seaTop: css(mix([36, 148, 160], [24, 74, 104])),
    seaBot: css(mix([8, 92, 116], [6, 44, 72])),
    sun: css(mix([255, 246, 200], [255, 150, 70])),
  };
}

export function drawWorld(ctx) {
  const c = skyColors();
  const hy = horizonY();
  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, hy + 40);
  sky.addColorStop(0, c.top); sky.addColorStop(0.62, c.mid); sky.addColorStop(1, c.low);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // Sun, low over the water, drifting with heading
  const sunX = W / 2 - Math.sin(S.heading) * 260 + 190;
  const sunY = hy - 118 + S.mission.dusk * 74;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 240);
  glow.addColorStop(0, "rgba(255,236,180,.95)");
  glow.addColorStop(0.18, "rgba(255,205,120,.55)");
  glow.addColorStop(1, "rgba(255,190,100,0)");
  ctx.fillStyle = glow; ctx.fillRect(sunX - 260, sunY - 260, 520, 520);
  ctx.fillStyle = c.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, TAU); ctx.fill();
  // Distant headlands (parallax silhouettes)
  ctx.fillStyle = S.mission.dusk > 0.6 ? "rgba(52,58,96,.75)" : "rgba(70,140,150,.55)";
  for (let i = 0; i < 5; i++) {
    const bx = ((i * 397 - S.heading * 180 - S.x * 0.02) % (W + 520) + W + 520) % (W + 520) - 260;
    const bh = 34 + (i % 3) * 26;
    ctx.beginPath();
    ctx.moveTo(bx - 240, hy + 2);
    ctx.quadraticCurveTo(bx - 60, hy - bh, bx + 60, hy - bh * 0.55);
    ctx.quadraticCurveTo(bx + 170, hy - bh * 0.8, bx + 250, hy + 2);
    ctx.closePath(); ctx.fill();
  }
  // Ocean
  const sea = ctx.createLinearGradient(0, hy, 0, H);
  sea.addColorStop(0, c.seaTop); sea.addColorStop(1, c.seaBot);
  ctx.fillStyle = sea; ctx.fillRect(0, hy, W, H - hy);
  drawGlitter(ctx, hy, sunX);
  drawWaveGrid(ctx);

  // World objects, far to near, rolled gently with the bank.
  ctx.save();
  ctx.translate(W / 2, H * 0.52);
  ctx.rotate(-S.bank * 0.42);
  ctx.translate(-W / 2, -H * 0.52);
  const drawables = [];
  for (const isl of S.islands) drawables.push({ z: dist2(isl), fn: () => drawIsland(ctx, isl) });
  for (const b of S.boats) drawables.push({ z: dist2(b), fn: () => drawBoat(ctx, b) });
  drawables.push({ z: dist2(S.lane), fn: () => drawLane(ctx) });
  S.rings.forEach((ring, i) => drawables.push({ z: dist2(ring), fn: () => drawRing(ctx, ring, i) }));
  for (const cl of S.clouds) drawables.push({ z: dist2(cl) + 4e6, fn: () => drawCloud(ctx, cl) });
  drawables.sort((a, b) => b.z - a.z).forEach(d => d.fn());
  drawBirds(ctx);
  drawParticles(ctx);
  ctx.restore();

  drawPlane(ctx);
  // Vignette + warm grade
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(2,26,36,.42)");
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}

function dist2(o) { const dx = o.x - S.x, dz = o.z - S.z; return dx * dx + dz * dz; }

function drawGlitter(ctx, hy, sunX) {
  const r = rng(77);
  ctx.save();
  for (let i = 0; i < 130; i++) {
    const t = r();
    const y = hy + 6 + t * t * (H - hy - 10);
    const spread = 30 + t * 330;
    const x = sunX + (r() - 0.5) * 2 * spread + Math.sin(S.t * 1.7 + i) * 4;
    const len = 6 + t * 46 * (0.4 + r());
    ctx.strokeStyle = `rgba(255,224,150,${0.10 + t * 0.34})`;
    ctx.lineWidth = 1 + t * 2.2;
    ctx.beginPath(); ctx.moveTo(x - len / 2, y); ctx.lineTo(x + len / 2, y); ctx.stroke();
  }
  ctx.restore();
}

function drawWaveGrid(ctx) {
  // Projected wave flecks on a world grid give speed over the water.
  const step = 260;
  const gx = Math.floor(S.x / step), gz = Math.floor(S.z / step);
  ctx.save();
  ctx.strokeStyle = "rgba(220,250,246,.20)";
  for (let i = -9; i <= 9; i++) {
    for (let j = 1; j <= 16; j++) {
      const wx = (gx + i) * step + ((i * 37 + j * 91) % 130);
      const wz = (gz + j) * step + ((i * 53 + j * 29) % 130);
      const p = project(wx, wz, 0);
      if (!p || p.x < -60 || p.x > W + 60 || p.y > H + 20) continue;
      const len = clamp(26 * p.scale, 2, 54);
      ctx.lineWidth = clamp(2.4 * p.scale, 0.6, 3);
      ctx.beginPath();
      ctx.moveTo(p.x - len / 2, p.y);
      ctx.quadraticCurveTo(p.x, p.y - len * 0.10, p.x + len / 2, p.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawIsland(ctx, isl) {
  const p = project(isl.x, isl.z, 0);
  if (!p || p.fwd > 9000) return;
  const rx = isl.rad * p.scale, ry = rx * 0.20;
  if (p.x + rx < -80 || p.x - rx > W + 80) return;
  const dusk = S.mission.dusk;
  // Reef halo, sand rim, green mound
  ctx.fillStyle = "rgba(120,230,205,.30)";
  ctx.beginPath(); ctx.ellipse(p.x, p.y, rx * 1.18, ry * 1.25, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = dusk > 0.6 ? "#c99a68" : "#f2d492";
  ctx.beginPath(); ctx.ellipse(p.x, p.y, rx, ry, 0, 0, TAU); ctx.fill();
  const moundH = isl.h * p.scale;
  const grad = ctx.createLinearGradient(0, p.y - moundH, 0, p.y);
  grad.addColorStop(0, dusk > 0.6 ? "#2c6b52" : "#4fae62");
  grad.addColorStop(1, dusk > 0.6 ? "#173f36" : "#2c7a4c");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(p.x - rx * 0.86, p.y);
  ctx.quadraticCurveTo(p.x - rx * 0.3, p.y - moundH, p.x + rx * 0.08, p.y - moundH * 0.92);
  ctx.quadraticCurveTo(p.x + rx * 0.55, p.y - moundH * 0.7, p.x + rx * 0.86, p.y);
  ctx.closePath(); ctx.fill();
  if (p.fwd > 4200) return;
  const r = rng(Math.floor(isl.seed));
  // Palms
  ctx.strokeStyle = dusk > 0.6 ? "#1d4a3a" : "#256b45";
  ctx.lineCap = "round";
  for (let i = 0; i < isl.palms; i++) {
    const px = p.x + (r() - 0.5) * rx * 1.25;
    const py = p.y - moundH * (0.25 + r() * 0.55);
    const ph = clamp(46 * p.scale, 3, 60);
    ctx.lineWidth = clamp(3.4 * p.scale, 0.8, 4);
    ctx.beginPath(); ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px + ph * 0.16, py - ph * 0.6, px + ph * 0.34, py - ph);
    ctx.stroke();
    for (let f = 0; f < 5; f++) {
      const a = -0.3 - f * 0.55;
      ctx.beginPath();
      ctx.moveTo(px + ph * 0.34, py - ph);
      ctx.quadraticCurveTo(
        px + ph * 0.34 + Math.cos(a) * ph * 0.42, py - ph + Math.sin(a) * ph * 0.30 - ph * 0.12,
        px + ph * 0.34 + Math.cos(a) * ph * 0.62, py - ph + Math.sin(a) * ph * 0.42 + ph * 0.10);
      ctx.stroke();
    }
  }
  // Village houses with lit windows at dusk
  for (let i = 0; i < isl.houses; i++) {
    const hx = p.x + (r() - 0.5) * rx * 1.1;
    const hy2 = p.y - moundH * (0.10 + r() * 0.3);
    const hw = clamp(34 * p.scale, 2, 44), hh = hw * 0.62;
    ctx.fillStyle = "#fff3da"; ctx.fillRect(hx - hw / 2, hy2 - hh, hw, hh);
    ctx.fillStyle = "#c8543c";
    ctx.beginPath(); ctx.moveTo(hx - hw * 0.62, hy2 - hh);
    ctx.lineTo(hx, hy2 - hh * 1.55); ctx.lineTo(hx + hw * 0.62, hy2 - hh);
    ctx.closePath(); ctx.fill();
    if (dusk > 0.25) { ctx.fillStyle = "#ffd977"; ctx.fillRect(hx - hw * 0.14, hy2 - hh * 0.62, hw * 0.28, hh * 0.34); }
  }
  if (isl.lighthouse) {
    const lx = p.x + rx * 0.52, ly = p.y - moundH * 0.35;
    const lh = clamp(120 * p.scale, 6, 150), lw = lh * 0.20;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? "#e8e2d2" : "#d94f3d";
      ctx.fillRect(lx - lw / 2 + i * lw * 0.03, ly - lh * (i + 1) / 4, lw * (1 - i * 0.06), lh / 4);
    }
    ctx.fillStyle = "#ffe9a3";
    ctx.beginPath(); ctx.arc(lx, ly - lh - lw * 0.35, lw * 0.42, 0, TAU); ctx.fill();
    if (dusk > 0.3) {
      const beam = ctx.createLinearGradient(lx, ly - lh, lx + lh * 3.4, ly - lh * 0.7);
      beam.addColorStop(0, "rgba(255,233,163,.5)"); beam.addColorStop(1, "rgba(255,233,163,0)");
      ctx.fillStyle = beam;
      ctx.beginPath(); ctx.moveTo(lx, ly - lh);
      ctx.lineTo(lx + lh * 3.4, ly - lh * 1.12); ctx.lineTo(lx + lh * 3.4, ly - lh * 0.35);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawBoat(ctx, b) {
  const p = project(b.x, b.z, 0);
  if (!p || p.fwd > 5200) return;
  const s = clamp(58 * p.scale, 1.5, 74);
  // Wake
  ctx.strokeStyle = "rgba(235,255,250,.45)"; ctx.lineWidth = clamp(2 * p.scale, 0.6, 3);
  ctx.beginPath(); ctx.moveTo(p.x - s * 0.4, p.y); ctx.lineTo(p.x - s * 2.1, p.y + s * 0.16);
  ctx.moveTo(p.x + s * 0.4, p.y); ctx.lineTo(p.x + s * 1.6, p.y + s * 0.20); ctx.stroke();
  // Hull + sail
  ctx.fillStyle = b.hue > 0.5 ? "#b5502f" : "#275f73";
  ctx.beginPath(); ctx.moveTo(p.x - s * 0.62, p.y - s * 0.10);
  ctx.lineTo(p.x + s * 0.62, p.y - s * 0.10); ctx.lineTo(p.x + s * 0.38, p.y + s * 0.16);
  ctx.lineTo(p.x - s * 0.38, p.y + s * 0.16); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#5b4230"; ctx.lineWidth = clamp(2.4 * p.scale, 0.7, 3);
  ctx.beginPath(); ctx.moveTo(p.x, p.y - s * 0.1); ctx.lineTo(p.x, p.y - s * 1.25); ctx.stroke();
  ctx.fillStyle = "rgba(255,248,228,.96)";
  ctx.beginPath(); ctx.moveTo(p.x, p.y - s * 1.22);
  ctx.lineTo(p.x + s * 0.66, p.y - s * 0.16); ctx.lineTo(p.x, p.y - s * 0.16);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,182,61,.9)";
  ctx.beginPath(); ctx.moveTo(p.x, p.y - s * 1.05);
  ctx.lineTo(p.x - s * 0.44, p.y - s * 0.18); ctx.lineTo(p.x, p.y - s * 0.18);
  ctx.closePath(); ctx.fill();
}

function drawLane(ctx) {
  const L = S.lane;
  const corners = [
    project(L.x - L.wid, L.z, 0), project(L.x + L.wid, L.z, 0),
    project(L.x + L.wid, L.z + L.len, 0), project(L.x - L.wid, L.z + L.len, 0),
  ];
  if (corners.some(c => !c)) return;
  const active = !nextRing();
  ctx.fillStyle = active ? "rgba(255,214,120,.20)" : "rgba(190,240,235,.10)";
  ctx.beginPath();
  corners.forEach((c, i) => i ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y));
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = active ? "rgba(255,214,120,.9)" : "rgba(220,245,240,.5)";
  ctx.lineWidth = 2; ctx.stroke();
  // Buoy lanterns down both edges + threshold chevrons
  for (let i = 0; i <= 7; i++) {
    const z = L.z + (L.len * i) / 7;
    for (const side of [-1, 1]) {
      const p = project(L.x + side * L.wid, z, 4);
      if (!p) continue;
      const rr = clamp(9 * p.scale, 1.6, 11);
      const pulse = 0.75 + 0.25 * Math.sin(S.t * 4 - i * 0.9);
      ctx.fillStyle = active ? `rgba(255,190,70,${pulse})` : "rgba(255,240,200,.75)";
      ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, TAU); ctx.fill();
      ctx.fillStyle = "#fff8e2";
      ctx.beginPath(); ctx.arc(p.x, p.y, rr * 0.42, 0, TAU); ctx.fill();
    }
  }
  const th = project(L.x, L.z, 2);
  if (th && active) {
    ctx.fillStyle = PAL.goldHi;
    ctx.font = `700 ${clamp(30 * th.scale, 11, 34)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.fillText("SPLASHDOWN LANE", th.x, th.y - clamp(46 * th.scale, 14, 52));
  }
}

function drawRing(ctx, ring, idx) {
  const p = project(ring.x, ring.z, ring.alt);
  if (!p || p.fwd > 8000) return;
  const rr = ring.r * p.scale;
  if (rr < 2.5) return;
  const isNext = idx === S.ringIdx;
  const pulse = isNext ? 1 + Math.sin(S.t * 4.4) * 0.045 : 1;
  // Support buoys / posts down to the water
  const base = project(ring.x, ring.z, 0);
  if (base && rr > 9) {
    ctx.strokeStyle = "rgba(255,244,214,.5)";
    ctx.lineWidth = clamp(3 * p.scale, 0.8, 4);
    for (const side of [-0.72, 0.72]) {
      ctx.beginPath();
      ctx.moveTo(p.x + rr * side, p.y + rr * 0.69);
      ctx.lineTo(base.x + rr * side * 1.25, base.y);
      ctx.stroke();
      ctx.fillStyle = ring.buoy ? PAL.coral : "#e8e2d2";
      ctx.beginPath(); ctx.ellipse(base.x + rr * side * 1.25, base.y, clamp(13 * p.scale, 2, 16), clamp(6 * p.scale, 1, 8), 0, 0, TAU); ctx.fill();
    }
  }
  if (ring.done) {
    ctx.strokeStyle = "rgba(140,235,190,.55)";
    ctx.lineWidth = clamp(rr * 0.10, 2, 12);
    ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, TAU); ctx.stroke();
    return;
  }
  // Halo, torus body, inner rim light
  const halo = ctx.createRadialGradient(p.x, p.y, rr * 0.6, p.x, p.y, rr * 1.55);
  halo.addColorStop(0, isNext ? "rgba(255,190,70,.34)" : "rgba(255,205,110,.13)");
  halo.addColorStop(1, "rgba(255,190,70,0)");
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(p.x, p.y, rr * 1.55 * pulse, 0, TAU); ctx.fill();
  ctx.lineWidth = clamp(rr * 0.17, 2.5, 26);
  ctx.strokeStyle = isNext ? PAL.gold : "rgba(255,205,120,.72)";
  ctx.beginPath(); ctx.arc(p.x, p.y, rr * pulse, 0, TAU); ctx.stroke();
  ctx.lineWidth = clamp(rr * 0.055, 1, 8);
  ctx.strokeStyle = PAL.goldHi;
  ctx.beginPath(); ctx.arc(p.x, p.y, rr * pulse * 0.90, Math.PI * 0.9, Math.PI * 1.75); ctx.stroke();
  // Lanterns around the rim
  const lanterns = 10;
  for (let i = 0; i < lanterns; i++) {
    const a = (i / lanterns) * TAU + S.t * (isNext ? 0.55 : 0.12);
    const lx = p.x + Math.cos(a) * rr * pulse, ly = p.y + Math.sin(a) * rr * pulse;
    ctx.fillStyle = i % 2 ? "#fff3cf" : PAL.coral;
    ctx.beginPath(); ctx.arc(lx, ly, clamp(rr * 0.075, 1.4, 9), 0, TAU); ctx.fill();
  }
  if (isNext && rr > 16) {
    ctx.fillStyle = "#fff8e2";
    ctx.font = `700 ${clamp(rr * 0.34, 13, 42)}px Georgia, serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(idx + 1), p.x, p.y - rr - clamp(rr * 0.30, 12, 40));
    // Guide chevrons pointing through
    ctx.fillStyle = `rgba(255,224,138,${0.55 + 0.4 * Math.sin(S.t * 5)})`;
    const cy = p.y + Math.sin(S.t * 3.2) * rr * 0.08;
    ctx.beginPath();
    ctx.moveTo(p.x - rr * 0.22, cy - rr * 0.16);
    ctx.lineTo(p.x + rr * 0.22, cy - rr * 0.16);
    ctx.lineTo(p.x, cy + rr * 0.18);
    ctx.closePath(); ctx.fill();
  }
}

function drawCloud(ctx, cl) {
  const p = project(cl.x, cl.z, cl.alt);
  if (!p || p.fwd > 11000) return;
  const s = clamp(118 * cl.s * p.scale, 4, 215);
  if (p.x + s < 0 || p.x - s > W) return;
  const dusk = S.mission.dusk;
  const r = rng(Math.floor(cl.seed));
  for (let i = 0; i < 6; i++) {
    const cx = p.x + (r() - 0.5) * s * 1.5;
    const cy = p.y + (r() - 0.5) * s * 0.30;
    const cr = s * (0.26 + r() * 0.30);
    const g = ctx.createRadialGradient(cx, cy - cr * 0.35, cr * 0.1, cx, cy, cr);
    g.addColorStop(0, dusk > 0.6 ? "rgba(255,190,160,.55)" : "rgba(255,255,255,.88)");
    g.addColorStop(0.7, dusk > 0.6 ? "rgba(214,130,140,.32)" : "rgba(235,248,250,.50)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(cx, cy, cr * 1.35, cr * 0.62, 0, 0, TAU); ctx.fill();
  }
}

function drawBirds(ctx) {
  ctx.strokeStyle = "rgba(10,50,64,.8)";
  ctx.lineCap = "round";
  for (const b of S.birds) {
    const p = project(b.x, b.z, b.alt);
    if (!p || p.fwd > 3600) continue;
    const s = clamp(17 * p.scale, 2, 22);
    const flap = Math.sin(S.t * 9 + b.ph) * s * 0.55;
    ctx.lineWidth = clamp(2.4 * p.scale, 0.8, 3);
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - flap);
    ctx.quadraticCurveTo(p.x - s * 0.35, p.y + s * 0.18, p.x, p.y);
    ctx.quadraticCurveTo(p.x + s * 0.35, p.y + s * 0.18, p.x + s, p.y - flap);
    ctx.stroke();
  }
}

function drawParticles(ctx) {
  for (const pt of S.particles) {
    const p = project(pt.x, pt.z, pt.alt);
    if (!p) continue;
    ctx.fillStyle = pt.color;
    ctx.globalAlpha = clamp(pt.life, 0, 1);
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(pt.r * p.scale, 1, 9), 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const sp of S.splashes) {
    const p = project(sp.x, sp.z, 0);
    if (!p) continue;
    ctx.strokeStyle = `rgba(240,255,252,${clamp(sp.life, 0, 1) * 0.8})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, sp.r * p.scale, sp.r * p.scale * 0.24, 0, 0, TAU);
    ctx.stroke();
  }
}

// The seaplane, seen from behind-above: high wing, twin floats, a mail
// sack in the open rear cockpit and a spinning prop disc up front.
export function drawPlane(ctx) {
  const bob = Math.sin(S.t * 2.1) * 3;
  const cx = W / 2 + S.bank * -26;
  const cy = H * 0.665 + bob - S.pitch * 46;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(S.bank * 0.85);
  const s = 1.06;
  ctx.scale(s, s);
  // Soft shadow far below is drawn by the HUD layer order; here, exhaust puffs.
  if (S.mode === "fly" && S.throttle > 0.75) {
    ctx.fillStyle = "rgba(255,255,255,.20)";
    for (let i = 0; i < 3; i++) {
      const px = -14 + i * 13, py = 26 + ((S.t * 90 + i * 17) % 34);
      ctx.beginPath(); ctx.arc(px, py, 4 + i * 2.4, 0, TAU); ctx.fill();
    }
  }
  // Tailplane + fin
  ctx.fillStyle = "#d94f3d";
  ctx.beginPath();
  ctx.moveTo(-58, 34); ctx.lineTo(58, 34); ctx.lineTo(44, 50); ctx.lineTo(-44, 50);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#b53a2a";
  ctx.beginPath();
  ctx.moveTo(-7, 44); ctx.lineTo(0, 6); ctx.lineTo(9, 44);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#fff3da";
  ctx.font = "700 11px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillText("TC", 0, 40);
  // Floats + struts
  for (const side of [-1, 1]) {
    ctx.strokeStyle = "#7a4a2c"; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(side * 16, 14); ctx.lineTo(side * 44, 52);
    ctx.moveTo(side * 10, 34); ctx.lineTo(side * 44, 56);
    ctx.stroke();
    const fy = S.floats ? 62 : 56;
    const grad = ctx.createLinearGradient(0, fy - 8, 0, fy + 10);
    grad.addColorStop(0, "#ffe9bd"); grad.addColorStop(1, "#c98d4e");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 44 - 52, fy + 2);
    ctx.quadraticCurveTo(side * 44 - 58, fy - 9, side * 44 - 34, fy - 8);
    ctx.lineTo(side * 44 + 40, fy - 6);
    ctx.quadraticCurveTo(side * 44 + 58, fy, side * 44 + 40, fy + 8);
    ctx.lineTo(side * 44 - 34, fy + 9);
    ctx.quadraticCurveTo(side * 44 - 52, fy + 8, side * 44 - 52, fy + 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#d94f3d";
    ctx.fillRect(side * 44 - 52, fy - 2, 104, 4);
  }
  // Fuselage
  const body = ctx.createLinearGradient(-30, 0, 30, 0);
  body.addColorStop(0, "#e8dcc0"); body.addColorStop(0.5, "#fff8e6"); body.addColorStop(1, "#d9c9a4");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -64);
  ctx.quadraticCurveTo(27, -52, 26, -8);
  ctx.quadraticCurveTo(25, 30, 13, 48);
  ctx.quadraticCurveTo(0, 56, -13, 48);
  ctx.quadraticCurveTo(-25, 30, -26, -8);
  ctx.quadraticCurveTo(-27, -52, 0, -64);
  ctx.closePath(); ctx.fill();
  // Coral cheatline
  ctx.fillStyle = "#ff6b4a";
  ctx.beginPath();
  ctx.moveTo(-26, 2); ctx.quadraticCurveTo(0, 10, 26, 2);
  ctx.lineTo(25, 14); ctx.quadraticCurveTo(0, 22, -25, 14);
  ctx.closePath(); ctx.fill();
  // Main wing (high, slight dihedral, flaps droop when set)
  const droop = S.flaps ? 13 : 0;
  for (const side of [-1, 1]) {
    const wg = ctx.createLinearGradient(0, -46, 0, -8);
    wg.addColorStop(0, "#fff3da"); wg.addColorStop(1, "#e3cf9f");
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(side * 12, -44);
    ctx.lineTo(side * 168, -30 + droop * 0.4);
    ctx.quadraticCurveTo(side * 182, -26 + droop * 0.4, side * 176, -14 + droop * 0.4);
    ctx.lineTo(side * 14, -12 + droop);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#d94f3d";
    ctx.beginPath();
    ctx.moveTo(side * 140, -33 + droop * 0.4);
    ctx.lineTo(side * 168, -30 + droop * 0.4);
    ctx.quadraticCurveTo(side * 182, -26 + droop * 0.4, side * 176, -14 + droop * 0.4);
    ctx.lineTo(side * 142, -17 + droop * 0.55);
    ctx.closePath(); ctx.fill();
    // Roundel
    ctx.fillStyle = "#0e7c86";
    ctx.beginPath(); ctx.arc(side * 104, -27 + droop * 0.5, 13, 0, TAU); ctx.fill();
    ctx.fillStyle = "#ffb63d";
    ctx.beginPath(); ctx.arc(side * 104, -27 + droop * 0.5, 6.5, 0, TAU); ctx.fill();
    // Wing struts
    ctx.strokeStyle = "rgba(122,74,44,.85)"; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(side * 14, 18); ctx.lineTo(side * 86, -18 + droop * 0.5); ctx.stroke();
  }
  // Cockpit, pilot, mail sack
  ctx.fillStyle = "#274b57";
  ctx.beginPath(); ctx.ellipse(0, -34, 17, 21, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = "#8fd8de";
  ctx.beginPath(); ctx.ellipse(-4, -42, 8, 11, -0.35, 0, TAU); ctx.fill();
  ctx.fillStyle = "#f2c79b";
  ctx.beginPath(); ctx.arc(0, -24, 9.5, 0, TAU); ctx.fill();
  ctx.fillStyle = "#7a4a2c";
  ctx.beginPath(); ctx.arc(0, -27, 9.8, Math.PI, TAU); ctx.fill();
  ctx.fillStyle = "#fff3da";
  ctx.beginPath(); ctx.ellipse(0, -36, 11, 4.6, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = "#c9a86a";
  ctx.beginPath(); ctx.ellipse(13, -2, 11, 13, 0.3, 0, TAU); ctx.fill();
  ctx.strokeStyle = "#8a6d3b"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(5, -12); ctx.quadraticCurveTo(13, -16, 21, -10); ctx.stroke();
  ctx.fillStyle = "#7a4a2c"; ctx.font = "700 9px Georgia, serif";
  ctx.fillText("MAIL", 13, 2);
  // Engine cowling + prop disc
  ctx.fillStyle = "#d94f3d";
  ctx.beginPath(); ctx.ellipse(0, -60, 19, 13, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = "#8f2f20";
  ctx.beginPath(); ctx.ellipse(0, -63, 12, 8, 0, 0, TAU); ctx.fill();
  const spin = S.mode === "title" ? 0.25 : S.throttle;
  ctx.save();
  ctx.translate(0, -66);
  ctx.fillStyle = `rgba(240,248,250,${0.10 + spin * 0.13})`;
  ctx.beginPath(); ctx.ellipse(0, 0, 62, 15, 0, 0, TAU); ctx.fill();
  ctx.rotate(Math.sin(S.t * 40) * 0.06);
  ctx.fillStyle = "rgba(90,58,34,.88)";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 33, 0, 32, 5.2, side * 0.10, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = "#ffb63d";
  ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, TAU); ctx.fill();
  ctx.restore();
  // Navigation lights
  const blink = (S.t % 1.2) < 0.75;
  ctx.fillStyle = blink ? "#ff4d4d" : "rgba(255,77,77,.35)";
  ctx.beginPath(); ctx.arc(-176, -20 + droop * 0.4, 4.6, 0, TAU); ctx.fill();
  ctx.fillStyle = blink ? "#3ddc84" : "rgba(61,220,132,.35)";
  ctx.beginPath(); ctx.arc(176, -20 + droop * 0.4, 4.6, 0, TAU); ctx.fill();
  ctx.restore();
}
