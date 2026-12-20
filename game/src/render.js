// Scene renderer: dawn sky, turquoise sea, layered islands, the harbour
// village, lighthouse, sailboats, target rings, the home runway and the
// red-and-cream mail seaplane, all drawn procedurally on canvas 2D.
// A simple chase camera projects world points (x east, y north, alt up).

import { VIEW } from './config.js';
import { terrainHeight } from './world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Camera for one frame: behind and above the plane, lagging its roll.
export function makeCamera(G) {
  const p = G.plane;
  const sinH = Math.sin(p.heading);
  const cosH = Math.cos(p.heading);
  // Horizon and world-roll lag the plane a touch, killing camera jitter
  // while still telegraphing pitch and bank.
  const cs = G.camSmooth || { horizon: null, roll: 0 };
  const targetHorizon = VIEW.horizon + p.pitch * 260;
  const targetRoll = -p.roll * 0.3;
  if (G.shotMode || cs.horizon === null || G.mode === 'title') {
    cs.horizon = targetHorizon;
    cs.roll = targetRoll;
  } else {
    cs.horizon += (targetHorizon - cs.horizon) * 0.1;
    cs.roll += (targetRoll - cs.roll) * 0.1;
  }
  const horizonY = cs.horizon;
  const rollTilt = cs.roll;
  const shakeX = Math.sin(G.state.time * 71) * p.shake * 5;
  const shakeY = Math.cos(G.state.time * 83) * p.shake * 4;
  return {
    horizonY,
    // Project a world point. fwd is metres ahead of the camera.
    project(x, y, alt) {
      const dx = x - p.x;
      const dy = y - p.y;
      const fwd = dx * sinH + dy * cosH + 30;
      const right = dx * cosH - dy * sinH;
      const up = alt - (p.alt + 9);
      const f = Math.max(fwd, 16);
      let sx = VIEW.w / 2 + (right / f) * VIEW.focal + shakeX;
      let sy = horizonY - (up / f) * VIEW.focal + shakeY;
      // Roll the whole world a little against the bank.
      const ox = sx - VIEW.w / 2;
      const oy = sy - VIEW.h / 2;
      const c = Math.cos(rollTilt);
      const s = Math.sin(rollTilt);
      sx = VIEW.w / 2 + ox * c - oy * s;
      sy = VIEW.h / 2 + ox * s + oy * c;
      return { x: sx, y: sy, fwd, scale: VIEW.focal / f };
    },
    depth(x, y) {
      return (x - p.x) * sinH + (y - p.y) * cosH;
    },
  };
}

function poly(ctx, points, fill) {
  if (points.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function ellipsePoints(cam, cx, cy, rx, ry, alt, wobbleSeed = 0) {
  const pts = [];
  const n = 42;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const wob = 1 + Math.sin(wobbleSeed + a * 3) * 0.045 + Math.sin(wobbleSeed * 2 + a * 5) * 0.03;
    pts.push(cam.project(cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob, alt));
  }
  return pts;
}

function drawSky(ctx, G, cam, pal) {
  const { w, h } = VIEW;
  const grad = ctx.createLinearGradient(0, 0, 0, cam.horizonY + 130);
  grad.addColorStop(0, pal.skyTop);
  grad.addColorStop(0.52, pal.skyMid);
  grad.addColorStop(0.76, pal.night ? pal.skyLow : '#d9b48c');
  grad.addColorStop(0.9, pal.skyLow);
  grad.addColorStop(1, pal.skyGlow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Sun low in the east-north-east; glow tracks its bearing.
  const sunBearing = 0.95; // radians clockwise from north
  let rel = sunBearing - G.plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) < 1.5) {
    const sx = w / 2 + Math.tan(rel) * VIEW.focal;
    const sy = cam.horizonY - (pal.night ? 46 : 86);
    const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 330);
    glow.addColorStop(0, pal.night ? 'rgba(255,150,90,0.75)' : 'rgba(255,240,190,0.95)');
    glow.addColorStop(0.25, pal.night ? 'rgba(255,120,80,0.32)' : 'rgba(255,214,140,0.45)');
    glow.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(sx, sy, pal.night ? 30 : 40, 0, Math.PI * 2);
    ctx.fillStyle = pal.sun;
    ctx.fill();
  }

  if (pal.night) {
    // Early stars in the upper sky.
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 90; i++) {
      const x = ((i * 173.3) % w);
      const y = ((i * 97.7) % (cam.horizonY * 0.62));
      ctx.globalAlpha = 0.25 + ((i * 37) % 10) / 14;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
}

function drawClouds(ctx, G, cam, pal) {
  const sorted = G.world.clouds
    .map((c) => ({ c, d: cam.depth(c.x, c.y) }))
    .filter((o) => o.d > 120 && o.d < 5200)
    .sort((a, b) => b.d - a.d);
  for (const { c } of sorted) {
    const pt = cam.project(c.x, c.y, c.alt);
    const s = clamp(c.size * pt.scale * 0.5, 8, 185);
    if (pt.x < -s * 2 || pt.x > VIEW.w + s * 2) continue;
    ctx.fillStyle = pal.cloudShade;
    for (const [ox, oy, r] of [[-0.7, 0.16, 0.55], [0, 0.1, 0.8], [0.75, 0.18, 0.5]]) {
      ctx.beginPath();
      ctx.ellipse(pt.x + ox * s, pt.y + oy * s * 0.4, r * s, r * s * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = pal.cloud;
    for (const [ox, oy, r] of [[-0.75, 0, 0.5], [-0.2, -0.16, 0.72], [0.4, -0.08, 0.62], [0.85, 0.02, 0.42]]) {
      ctx.beginPath();
      ctx.ellipse(pt.x + ox * s, pt.y + oy * s * 0.4, r * s, r * s * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawSea(ctx, G, cam, pal) {
  const { w, h } = VIEW;
  const grad = ctx.createLinearGradient(0, cam.horizonY, 0, h);
  grad.addColorStop(0, pal.seaFar);
  grad.addColorStop(0.18, pal.seaNear);
  grad.addColorStop(0.55, pal.seaNear);
  grad.addColorStop(1, pal.seaDeep);
  // Sea polygon under the tilted horizon line.
  const tilt = G.camSmooth ? G.camSmooth.roll : -G.plane.roll * 0.3;
  const dy = Math.tan(tilt) * (w / 2 + 80);
  ctx.beginPath();
  ctx.moveTo(-80, cam.horizonY - dy);
  ctx.lineTo(w + 80, cam.horizonY + dy);
  ctx.lineTo(w + 80, h + 40);
  ctx.lineTo(-80, h + 40);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Sun glitter: twinkling points on the water around the plane.
  const t = G.state.time;
  for (const g of G.world.glitter) {
    const gx = G.plane.x + ((g.x + 1800) % 3600) - 1800;
    const gy = G.plane.y + ((g.y + 1800) % 3600) - 1800;
    const pt = cam.project(gx, gy, 0);
    if (pt.fwd < 60 || pt.fwd > 2400) continue;
    if (pt.x < 0 || pt.x > w || pt.y < cam.horizonY - 6 || pt.y > h) continue;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.2 + g.tw));
    const len = clamp(15 * pt.scale, 2, 15);
    ctx.strokeStyle = pal.night ? `rgba(255,190,130,${0.5 * tw})` : `rgba(255,250,220,${0.65 * tw})`;
    ctx.lineWidth = clamp(2.4 * pt.scale, 1, 3);
    ctx.beginPath();
    ctx.moveTo(pt.x - len / 2, pt.y);
    ctx.lineTo(pt.x + len / 2, pt.y);
    ctx.stroke();
  }
}

function drawDistant(ctx, G, cam, pal) {
  // Hazy hill silhouettes sitting on the horizon line.
  for (const d of G.world.distant) {
    const depth = cam.depth(d.x, d.y);
    if (depth < 900) continue;
    const base = cam.project(d.x, d.y, 0);
    const w = clamp(d.rx * base.scale, 30, 900);
    const h = clamp(d.h * base.scale * 0.55, 6, 120);
    if (base.x < -w || base.x > VIEW.w + w) continue;
    ctx.beginPath();
    ctx.moveTo(base.x - w, cam.horizonY + 4);
    ctx.quadraticCurveTo(base.x - w * 0.45, cam.horizonY - h, base.x - w * 0.12, cam.horizonY - h * 0.82);
    ctx.quadraticCurveTo(base.x + w * 0.25, cam.horizonY - h * 1.08, base.x + w * 0.55, cam.horizonY - h * 0.6);
    ctx.quadraticCurveTo(base.x + w * 0.85, cam.horizonY - h * 0.3, base.x + w, cam.horizonY + 4);
    ctx.closePath();
    ctx.fillStyle = pal.distant;
    ctx.globalAlpha = 0.75;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawIsland(ctx, G, cam, pal, island) {
  const depth = cam.depth(island.x, island.y);
  if (depth < -island.ry - 260 || depth > 4600) return;
  // Foam edge, wet sand, dry sand, then grass rising to the hilltop.
  const foam = ellipsePoints(cam, island.x, island.y, island.rx * 1.035, island.ry * 1.035, 0, island.seed);
  poly(ctx, foam, pal.foam);
  poly(ctx, ellipsePoints(cam, island.x, island.y, island.rx, island.ry, 1, island.seed), pal.sandWet);
  poly(ctx, ellipsePoints(cam, island.x, island.y, island.rx * 0.965, island.ry * 0.965, 3, island.seed), pal.sand);
  // Grass starts near the sand rim and rises in shaded terraces to the hill.
  const grassBase = ellipsePoints(cam, island.x, island.y, island.rx * 0.9, island.ry * 0.9, island.h * 0.34, island.seed);
  const sandTop = ellipsePoints(cam, island.x, island.y, island.rx * 0.965, island.ry * 0.965, 3, island.seed);
  poly(ctx, [...sandTop, ...grassBase.slice().reverse()], pal.cliff);
  poly(ctx, grassBase, pal.grassDark);
  poly(ctx, ellipsePoints(cam, island.x, island.y + island.ry * 0.05, island.rx * 0.74, island.ry * 0.74, island.h * 0.68, island.seed), pal.grass);
  poly(ctx, ellipsePoints(cam, island.x - island.rx * 0.14, island.y + island.ry * 0.12, island.rx * 0.4, island.ry * 0.4, island.h, island.seed + 9), pal.hill);
  // Darker vegetation patches break up the flat grass.
  for (let i = 0; i < 6; i++) {
    const pa = island.seed + i * 1.13;
    const px = island.x + Math.cos(pa) * island.rx * 0.45;
    const py = island.y + Math.sin(pa) * island.ry * 0.45;
    ctx.globalAlpha = 0.16;
    poly(ctx, ellipsePoints(cam, px, py, island.rx * 0.17, island.ry * 0.15, island.h * 0.72, island.seed + i), pal.grassDark);
    ctx.globalAlpha = 1;
  }
  // Sun from the east: shade the western slope, light the eastern rim.
  ctx.globalAlpha = 0.14;
  poly(ctx, ellipsePoints(cam, island.x - island.rx * 0.3, island.y, island.rx * 0.62, island.ry * 0.8, island.h * 0.55, island.seed), '#123d24');
  ctx.globalAlpha = 1;
  // A second smaller hill for silhouette variety.
  poly(ctx, ellipsePoints(cam, island.x + island.rx * 0.3, island.y - island.ry * 0.18, island.rx * 0.26, island.ry * 0.26, island.h * 0.88, island.seed + 4), pal.hill);
}

function drawRunway(ctx, G, cam, pal) {
  const rw = G.world.runway;
  const depth = cam.depth(rw.x, (rw.thresholdY + rw.farY) / 2);
  if (depth < -700 || depth > 4200) return;
  const hw = rw.halfWidth;
  const corners = [
    cam.project(rw.x - hw, rw.thresholdY, 7), cam.project(rw.x + hw, rw.thresholdY, 7),
    cam.project(rw.x + hw, rw.farY, 7), cam.project(rw.x - hw, rw.farY, 7),
  ];
  poly(ctx, corners, '#2e333b');
  ctx.beginPath();
  corners.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // Edge lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    const a = cam.project(rw.x + side * (hw - 2), rw.thresholdY, 7.2);
    const b = cam.project(rw.x + side * (hw - 2), rw.farY, 7.2);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  // Threshold piano keys.
  ctx.fillStyle = '#ffffff';
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const a = cam.project(rw.x + i * 6.4 - 1.8, rw.thresholdY + 4, 7.2);
    const b = cam.project(rw.x + i * 6.4 + 1.8, rw.thresholdY + 4, 7.2);
    const c = cam.project(rw.x + i * 6.4 + 1.8, rw.thresholdY + 34, 7.2);
    const d = cam.project(rw.x + i * 6.4 - 1.8, rw.thresholdY + 34, 7.2);
    poly(ctx, [a, b, c, d], '#ffffff');
  }
  // Centreline dashes.
  for (let y = rw.thresholdY + 60; y < rw.farY - 30; y += 56) {
    const a = cam.project(rw.x - 1.6, y, 7.2);
    const b = cam.project(rw.x + 1.6, y, 7.2);
    const c = cam.project(rw.x + 1.6, y + 30, 7.2);
    const d = cam.project(rw.x - 1.6, y + 30, 7.2);
    poly(ctx, [a, b, c, d], 'rgba(255,255,255,0.92)');
  }
  // Runway number, readable on approach.
  const num = cam.project(rw.x, rw.thresholdY + 78, 7.3);
  const numSize = clamp(30 * num.scale, 4, 44);
  if (numSize > 7) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = `700 ${numSize}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('36', num.x, num.y);
  }
  // Edge lights and the approach light ladder south of the threshold.
  const t = G.state.time;
  const light = (x, y, alt, colour, r) => {
    const pt = cam.project(x, y, alt);
    if (pt.fwd < 20) return;
    const rad = clamp(r * pt.scale, 1.2, 7);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, rad * 2.4, 0, Math.PI * 2);
    ctx.fillStyle = colour.replace('A', '0.22');
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
    ctx.fillStyle = colour.replace('A', '1');
    ctx.fill();
  };
  for (let y = rw.thresholdY; y <= rw.farY; y += 64) {
    light(rw.x - hw - 3, y, 8, 'rgba(255,220,140,A)', 1.6);
    light(rw.x + hw + 3, y, 8, 'rgba(255,220,140,A)', 1.6);
  }
  for (let i = 1; i <= 7; i++) {
    const flash = 0.55 + 0.45 * Math.sin(t * 5 - i * 0.9);
    light(rw.x, rw.thresholdY - i * 46, 6, `rgba(255,255,255,${'A'})`, 1.4 + flash);
    light(rw.x - 9, rw.thresholdY - i * 46, 6, 'rgba(255,240,200,A)', 1.1);
    light(rw.x + 9, rw.thresholdY - i * 46, 6, 'rgba(255,240,200,A)', 1.1);
  }
  // PAPI pair beside the threshold: white over red on the glide path.
  light(rw.x - hw - 14, rw.thresholdY + 90, 8, 'rgba(255,255,255,A)', 2);
  light(rw.x - hw - 14, rw.thresholdY + 106, 8, 'rgba(255,70,60,A)', 2);
  void pal;
}

function drawDropZone(ctx, G, cam) {
  const dz = G.world.dropZone;
  const depth = cam.depth(dz.x, dz.y);
  if (depth < -200 || depth > 3400) return;
  const pts = ellipsePoints(cam, dz.x, dz.y, dz.r, dz.r, 26, 0);
  ctx.beginPath();
  pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,176,64,0.95)';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 9]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,176,64,0.10)';
  ctx.fill();
  const c = cam.project(dz.x, dz.y, 30);
  const s = clamp(30 * c.scale, 6, 40);
  // Parcel glyph in the middle of the zone.
  ctx.fillStyle = '#ffb040';
  ctx.fillRect(c.x - s * 0.32, c.y - s * 0.24, s * 0.64, s * 0.48);
  ctx.strokeStyle = '#7a4a12';
  ctx.lineWidth = 2;
  ctx.strokeRect(c.x - s * 0.32, c.y - s * 0.24, s * 0.64, s * 0.48);
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - s * 0.24);
  ctx.lineTo(c.x, c.y + s * 0.24);
  ctx.stroke();
  if (s > 13) {
    ctx.fillStyle = '#fff3d6';
    ctx.font = `700 ${clamp(s * 0.52, 10, 20)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('DROP ZONE', c.x, c.y + s * 0.85);
  }
}

function drawBoats(ctx, G, cam, pal) {
  const boats = G.world.boats
    .map((b) => ({ b, d: cam.depth(b.x, b.y) }))
    .filter((o) => o.d > 40 && o.d < 3000)
    .sort((a, b) => b.d - a.d);
  for (const { b } of boats) {
    const pt = cam.project(b.x, b.y, 0);
    const s = clamp(b.size * pt.scale, 2, 90);
    if (s < 4) continue;
    const bob = Math.sin(G.state.time * 1.4 + b.phase) * s * 0.03;
    ctx.save();
    ctx.translate(pt.x, pt.y + bob);
    // Wake.
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.beginPath();
    ctx.moveTo(-s * 0.9, s * 0.16);
    ctx.quadraticCurveTo(0, s * 0.3, s * 0.9, s * 0.16);
    ctx.stroke();
    // Hull.
    ctx.beginPath();
    ctx.moveTo(-s * 0.62, 0);
    ctx.lineTo(s * 0.62, 0);
    ctx.lineTo(s * 0.4, s * 0.3);
    ctx.lineTo(-s * 0.4, s * 0.3);
    ctx.closePath();
    ctx.fillStyle = '#8e3a30';
    ctx.fill();
    ctx.fillStyle = '#fdf6e9';
    ctx.fillRect(-s * 0.62, -s * 0.07, s * 1.24, s * 0.08);
    // Mast and sails.
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = Math.max(1, s * 0.045);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s * 1.5); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 0.05, -s * 1.46);
    ctx.lineTo(s * 0.05, -s * 0.12);
    ctx.lineTo(s * 0.58, -s * 0.12);
    ctx.closePath();
    ctx.fillStyle = pal.night ? '#d8d2c0' : '#ffffff';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-s * 0.05, -s * 1.34);
    ctx.lineTo(-s * 0.05, -s * 0.12);
    ctx.lineTo(-s * 0.44, -s * 0.12);
    ctx.closePath();
    ctx.fillStyle = pal.night ? '#b8b2a0' : '#f3e9d2';
    ctx.fill();
    ctx.restore();
  }
}

function drawRoad(ctx, G, cam, pal) {
  const pts = G.world.road.map((pt) => cam.project(pt.x, pt.y, terrainHeight(G.world, pt.x, pt.y) + 0.6));
  if (pts.every((pt) => pt.fwd < 0)) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [width, colour] of [[13, 'rgba(120,90,55,0.55)'], [9, pal.sandWet]]) {
    ctx.beginPath();
    pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

function drawHouses(ctx, G, cam, pal) {
  const houses = G.world.houses
    .map((h) => ({ h, d: cam.depth(h.x, h.y) }))
    .filter((o) => o.d > 30 && o.d < 3200)
    .sort((a, b) => b.d - a.d);
  const wallTones = [pal.houseWall, '#f7e3c2', '#f3d9c8', '#e9e4d2'];
  const roofTones = [pal.roof, '#b0452f', '#96503a', '#7d5a44'];
  for (const { h } of houses) {
    // Grounded on the actual terrain, never a fixed altitude.
    const groundAlt = terrainHeight(G.world, h.x, h.y);
    const base = cam.project(h.x, h.y, groundAlt);
    const wpx = clamp(h.w * base.scale, 2, 130);
    if (wpx < 4) continue;
    const hpx = wpx * (h.h / h.w) * 0.92;
    const x = base.x - wpx / 2;
    const y = base.y - hpx;
    const side = wpx * 0.2; // pseudo-3D side wall, sun side
    // Ground shadow thrown west, away from the eastern sun.
    ctx.beginPath();
    ctx.ellipse(base.x - wpx * 0.28, base.y + hpx * 0.04, wpx * 0.72, hpx * 0.16, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,50,35,0.28)';
    ctx.fill();
    // Side wall first, then the front face.
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x + wpx, y - hpx * 0.12, side, hpx * 0.94);
    ctx.fillStyle = wallTones[Math.floor(h.tone * wallTones.length) % wallTones.length];
    ctx.fillRect(x, y, wpx, hpx);
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    ctx.fillRect(x + wpx * 0.78, y, wpx * 0.22, hpx);
    // Foundation plinth so walls meet the ground deliberately.
    ctx.fillStyle = '#9a8a76';
    ctx.fillRect(x - wpx * 0.03, base.y - hpx * 0.09, wpx * 1.06 + side, hpx * 0.09);
    // Roof: overhanging eaves, shaded far slope, ridge line, gable.
    const roofH = hpx * 0.5;
    const roof = roofTones[Math.floor(h.roofTone * roofTones.length) % roofTones.length];
    ctx.beginPath();
    ctx.moveTo(x - wpx * 0.1, y + 1);
    ctx.lineTo(base.x, y - roofH);
    ctx.lineTo(base.x + side, y - roofH - hpx * 0.12);
    ctx.lineTo(x + wpx + side + wpx * 0.06, y - hpx * 0.12 + 1);
    ctx.lineTo(x + wpx * 1.1, y + 1);
    ctx.closePath();
    ctx.fillStyle = roof;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(base.x, y - roofH);
    ctx.lineTo(base.x + side, y - roofH - hpx * 0.12);
    ctx.lineTo(x + wpx + side + wpx * 0.06, y - hpx * 0.12 + 1);
    ctx.lineTo(x + wpx * 1.1, y + 1);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,35,20,0.55)';
    ctx.lineWidth = Math.max(1, wpx * 0.025);
    ctx.beginPath();
    ctx.moveTo(base.x, y - roofH);
    ctx.lineTo(base.x + side, y - roofH - hpx * 0.12);
    ctx.stroke();
    // Gable triangle under the front roof peak.
    ctx.beginPath();
    ctx.moveTo(x + wpx * 0.14, y);
    ctx.lineTo(base.x, y - roofH * 0.82);
    ctx.lineTo(x + wpx * 0.86, y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();
    if (h.chimney && wpx > 16) {
      ctx.fillStyle = '#8a6a58';
      ctx.fillRect(x + wpx * 0.68, y - roofH * 0.98, wpx * 0.1, roofH * 0.42);
      ctx.fillStyle = '#6e5244';
      ctx.fillRect(x + wpx * 0.66, y - roofH * 1.02, wpx * 0.14, roofH * 0.09);
    }
    if (wpx > 13) {
      // Door on the ground floor, framed windows in two aligned columns.
      const doorW = wpx * 0.17;
      const doorX = h.doorSide > 0 ? x + wpx * 0.62 : x + wpx * 0.2;
      ctx.fillStyle = '#6e4526';
      ctx.fillRect(doorX, base.y - hpx * 0.46, doorW, hpx * 0.46);
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.arc(doorX + doorW * 0.78, base.y - hpx * 0.23, Math.max(1, wpx * 0.02), 0, Math.PI * 2);
      ctx.fill();
      const ww = Math.max(2, wpx * 0.15);
      const wh = Math.max(2, hpx * 0.2);
      for (const fx of [0.16, 0.68]) {
        for (const fy of [0.18, 0.52]) {
          if (fy > 0.4 && Math.abs(x + wpx * fx - doorX) < wpx * 0.2) continue;
          ctx.fillStyle = '#7a5c3e';
          ctx.fillRect(x + wpx * fx - 1.5, y + hpx * fy - 1.5, ww + 3, wh + 3);
          ctx.fillStyle = h.lit ? pal.window : 'rgba(70,100,130,0.9)';
          ctx.fillRect(x + wpx * fx, y + hpx * fy, ww, wh);
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.fillRect(x + wpx * fx, y + hpx * fy, ww * 0.4, wh * 0.45);
        }
      }
      if (h.lit && pal.night) {
        ctx.fillStyle = 'rgba(255,200,90,0.14)';
        ctx.beginPath();
        ctx.arc(base.x, y + hpx * 0.45, wpx * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawPalms(ctx, G, cam, pal) {
  const palms = G.world.palms
    .map((p) => ({ p, d: cam.depth(p.x, p.y) }))
    .filter((o) => o.d > 30 && o.d < 2600)
    .sort((a, b) => b.d - a.d)
    .slice(-150);
  for (const { p } of palms) {
    const base = cam.project(p.x, p.y, terrainHeight(G.world, p.x, p.y));
    const hpx = clamp(p.size * base.scale, 2, 150);
    if (hpx < 5) continue;
    ctx.beginPath();
    ctx.ellipse(base.x - hpx * 0.22, base.y + 1, hpx * 0.34, hpx * 0.07, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,50,35,0.25)';
    ctx.fill();
    const sway = Math.sin(G.state.time * 1.1 + p.phase) * hpx * 0.03;
    const topX = base.x + p.lean * hpx * 0.5 + sway;
    const topY = base.y - hpx;
    ctx.strokeStyle = '#7a5a38';
    ctx.lineWidth = clamp(hpx * 0.07, 1, 6);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.quadraticCurveTo(base.x + p.lean * hpx * 0.2, base.y - hpx * 0.6, topX, topY);
    ctx.stroke();
    ctx.strokeStyle = pal.night ? '#1e5c34' : '#2e8b47';
    ctx.lineWidth = clamp(hpx * 0.055, 1, 5);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + p.phase;
      const fx = Math.cos(a) * hpx * 0.52;
      const fy = Math.sin(a) * hpx * 0.16 - hpx * 0.14;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(topX + fx * 0.6, topY + fy - hpx * 0.12, topX + fx, topY + fy + hpx * 0.16);
      ctx.stroke();
    }
    ctx.fillStyle = '#6b4a26';
    ctx.beginPath();
    ctx.arc(topX, topY + hpx * 0.04, clamp(hpx * 0.07, 1, 5), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLighthouse(ctx, G, cam, pal) {
  const lh = G.world.lighthouse;
  const depth = cam.depth(lh.x, lh.y);
  if (depth < -100 || depth > 4200) return;
  const base = cam.project(lh.x, lh.y, terrainHeight(G.world, lh.x, lh.y));
  const hpx = clamp(lh.h * base.scale, 4, 340);
  if (hpx < 6) return;
  const wBot = hpx * 0.2;
  const wTop = hpx * 0.13;
  const bands = 5;
  for (let i = 0; i < bands; i++) {
    const y0 = base.y - (hpx * i) / bands;
    const y1 = base.y - (hpx * (i + 1)) / bands;
    const wa = wBot + (wTop - wBot) * (i / bands);
    const wb = wBot + (wTop - wBot) * ((i + 1) / bands);
    ctx.beginPath();
    ctx.moveTo(base.x - wa / 2, y0);
    ctx.lineTo(base.x + wa / 2, y0);
    ctx.lineTo(base.x + wb / 2, y1);
    ctx.lineTo(base.x - wb / 2, y1);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#d63c2e' : '#fdf6e9';
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.13)';
    ctx.fillRect(base.x + wa * 0.18, y1, wa * 0.32, y0 - y1);
  }
  const topY = base.y - hpx;
  // Gallery, lamp room and cap.
  ctx.fillStyle = '#2c3540';
  ctx.fillRect(base.x - wTop * 0.72, topY - hpx * 0.035, wTop * 1.44, hpx * 0.045);
  ctx.fillStyle = pal.night ? '#ffe9a8' : '#cfe8f5';
  ctx.fillRect(base.x - wTop * 0.42, topY - hpx * 0.13, wTop * 0.84, hpx * 0.1);
  ctx.beginPath();
  ctx.moveTo(base.x - wTop * 0.62, topY - hpx * 0.13);
  ctx.lineTo(base.x, topY - hpx * 0.24);
  ctx.lineTo(base.x + wTop * 0.62, topY - hpx * 0.13);
  ctx.closePath();
  ctx.fillStyle = '#d63c2e';
  ctx.fill();
  // Keeper cottage at the foot.
  ctx.fillStyle = pal.houseWall;
  ctx.fillRect(base.x + wBot * 0.55, base.y - hpx * 0.13, wBot * 0.95, hpx * 0.13);
  ctx.beginPath();
  ctx.moveTo(base.x + wBot * 0.48, base.y - hpx * 0.13);
  ctx.lineTo(base.x + wBot * 1.02, base.y - hpx * 0.22);
  ctx.lineTo(base.x + wBot * 1.56, base.y - hpx * 0.13);
  ctx.closePath();
  ctx.fillStyle = pal.roof;
  ctx.fill();
  if (pal.night) {
    // Rotating beam sweeping the water.
    const lampX = base.x;
    const lampY = topY - hpx * 0.08;
    const ang = G.state.time * 0.55;
    for (const dir of [0, Math.PI]) {
      const a = ang + dir;
      const len = hpx * 5.2;
      const spread = 0.085;
      const grad = ctx.createRadialGradient(lampX, lampY, 4, lampX, lampY, len);
      grad.addColorStop(0, 'rgba(255,238,170,0.5)');
      grad.addColorStop(1, 'rgba(255,238,170,0)');
      ctx.beginPath();
      ctx.moveTo(lampX, lampY);
      ctx.lineTo(lampX + Math.cos(a - spread) * len, lampY + Math.sin(a - spread) * len * 0.42);
      ctx.lineTo(lampX + Math.cos(a + spread) * len, lampY + Math.sin(a + spread) * len * 0.42);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }
    const glow = ctx.createRadialGradient(lampX, lampY, 2, lampX, lampY, hpx * 0.55);
    glow.addColorStop(0, 'rgba(255,240,180,0.9)');
    glow.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lampX, lampY, hpx * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRings(ctx, G, cam) {
  const st = G.state;
  const rings = G.world.rings
    .map((r) => ({ r, d: cam.depth(r.x, r.y) }))
    .filter((o) => o.d > -80 && o.d < (o.r.index === st.ringIndex ? 3800 : 2100))
    .sort((a, b) => b.d - a.d);
  for (const { r } of rings) {
    const isNext = st.phase === 'rings' && r.index === st.ringIndex;
    const axisX = r.ny;
    const axisY = -r.nx;
    const pts = [];
    const n = 40;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push(cam.project(
        r.x + axisX * Math.cos(a) * r.r,
        r.y + axisY * Math.cos(a) * r.r,
        r.alt + Math.sin(a) * r.r,
      ));
    }
    const centre = cam.project(r.x, r.y, r.alt);
    const lineW = clamp(2.6 * centre.scale, 1.6, 15);
    const colour = r.done ? 'rgba(90,220,200,0.4)'
      : r.kind === 'fuel' ? '#3fe08a'
        : isNext ? '#ffc21f' : 'rgba(255,214,120,0.75)';
    ctx.beginPath();
    pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.closePath();
    if (isNext) {
      const pulse = 0.1 + 0.05 * Math.sin(G.state.time * 4 + r.pulse);
      ctx.fillStyle = r.kind === 'fuel' ? `rgba(63,224,138,${pulse})` : `rgba(255,194,31,${pulse})`;
      ctx.fill();
      ctx.strokeStyle = r.kind === 'fuel' ? 'rgba(63,224,138,0.4)' : 'rgba(255,194,31,0.42)';
      ctx.lineWidth = lineW * 2.6;
      ctx.stroke();
    }
    ctx.strokeStyle = colour;
    ctx.lineWidth = lineW;
    ctx.stroke();
    // Chevrons on the next ring point the way through.
    if (isNext && centre.scale > 0.25) {
      ctx.fillStyle = colour;
      const top = pts[10]; // near the top of the gate
      const s = clamp(16 * centre.scale, 6, 26);
      ctx.beginPath();
      ctx.moveTo(top.x - s, top.y - s * 1.5);
      ctx.lineTo(top.x + s, top.y - s * 1.5);
      ctx.lineTo(top.x, top.y - s * 0.55);
      ctx.closePath();
      ctx.fill();
    }
    // Number or FUEL tag at the top of the gate.
    const tag = cam.project(r.x, r.y, r.alt + r.r + 12);
    const tagSize = centre.fwd < 1300 ? clamp(24 * centre.scale, 0, 21) : 0;
    if (tagSize > 9 && !r.done) {
      ctx.font = `800 ${tagSize}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(20,30,45,0.75)';
      const label = r.kind === 'fuel' ? 'FUEL' : String(r.index + 1);
      ctx.strokeText(label, tag.x, tag.y);
      ctx.fillStyle = colour;
      ctx.fillText(label, tag.x, tag.y);
    }
  }
}

function drawParcels(ctx, G, cam) {
  for (const parcel of G.state.parcels) {
    const pt = cam.project(parcel.x, parcel.y, parcel.alt);
    if (pt.fwd < 15 || pt.fwd > 2600) continue;
    const s = clamp(15 * pt.scale, 3, 54);
    const sway = Math.sin(parcel.sway) * s * 0.35;
    if (!parcel.landed) {
      // Parachute canopy.
      ctx.beginPath();
      ctx.arc(pt.x + sway, pt.y - s * 1.15, s * 0.95, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = '#ff8c42';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = Math.max(1, s * 0.07);
      for (const fx of [-0.9, -0.45, 0, 0.45, 0.9]) {
        ctx.beginPath();
        ctx.moveTo(pt.x + sway + fx * s * 0.95, pt.y - s * 1.15);
        ctx.lineTo(pt.x + sway * 0.4, pt.y - s * 0.28);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#c98d4e';
    ctx.fillRect(pt.x + sway * 0.4 - s * 0.34, pt.y - s * 0.3, s * 0.68, s * 0.55);
    ctx.strokeStyle = '#7a4a12';
    ctx.lineWidth = Math.max(1, s * 0.06);
    ctx.strokeRect(pt.x + sway * 0.4 - s * 0.34, pt.y - s * 0.3, s * 0.68, s * 0.55);
  }
}

function drawBirds(ctx, G, cam) {
  ctx.strokeStyle = 'rgba(35,50,70,0.8)';
  for (const bird of G.world.birds) {
    const bx = bird.x + Math.sin(G.state.time * 0.05 + bird.phase) * 300;
    const pt = cam.project(bx, bird.y, bird.alt + Math.sin(G.state.time + bird.phase) * 6);
    if (pt.fwd < 80 || pt.fwd > 2200) continue;
    const s = clamp(9 * pt.scale, 2, 20);
    const flap = Math.sin(G.state.time * 9 + bird.phase) * s * 0.55;
    ctx.lineWidth = Math.max(1.2, s * 0.16);
    ctx.beginPath();
    ctx.moveTo(pt.x - s, pt.y - flap);
    ctx.quadraticCurveTo(pt.x - s * 0.4, pt.y + s * 0.25, pt.x, pt.y);
    ctx.quadraticCurveTo(pt.x + s * 0.4, pt.y + s * 0.25, pt.x + s, pt.y - flap);
    ctx.stroke();
  }
}

// The mail seaplane, big in frame: red and cream, twin floats, spinning
// prop, banking with the pilot. Drawn tail-near, nose-far, with believable
// proportions: tapered floats on braced struts, dihedral wing, framed
// canopy, visible tailplane and fin, and a prop disc that reads as a
// propeller rather than a rotor.
export function drawPlane(ctx, G, cx, cy, scale = 1) {
  const p = G.plane;
  ctx.save();
  // Nose rises and falls a little with pitch; bank rotates the airframe.
  ctx.translate(cx, cy - p.pitch * 26 * scale);
  ctx.rotate(p.roll * 0.82);
  ctx.scale(scale * 0.86, scale * 0.86 * (1 - Math.abs(p.pitch) * 0.1));

  const red = '#d63c2e';
  const redDark = '#a82a20';
  const cream = '#fdf3dc';
  const creamShade = '#ecd9ae';
  const strut = '#4a4238';

  // Floats: tapered hulls with a step, upturned bows, red cheatline.
  for (const side of [-1, 1]) {
    const fx = side * 74;
    ctx.beginPath();
    ctx.moveTo(fx - 13, 66);
    ctx.lineTo(fx + 13, 66);
    ctx.lineTo(fx + 10, -34);
    ctx.quadraticCurveTo(fx + 7, -62, fx, -70);
    ctx.quadraticCurveTo(fx - 8, -62, fx - 10, -34);
    ctx.closePath();
    const floatGrad = ctx.createLinearGradient(fx - 13, 0, fx + 13, 0);
    floatGrad.addColorStop(0, creamShade);
    floatGrad.addColorStop(0.5, cream);
    floatGrad.addColorStop(1, '#d9c08e');
    ctx.fillStyle = floatGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,50,0.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Step and waterline shading on the aft hull.
    ctx.beginPath();
    ctx.moveTo(fx - 13, 66);
    ctx.lineTo(fx + 13, 66);
    ctx.lineTo(fx + 11, 6);
    ctx.lineTo(fx - 11, 6);
    ctx.closePath();
    ctx.fillStyle = 'rgba(90,70,40,0.16)';
    ctx.fill();
    ctx.fillStyle = red;
    ctx.fillRect(fx - 11, -30, 22, 9);
    // Braced struts: front pair to the wing spar, rear pair to the belly,
    // plus a cross brace between the floats.
    ctx.strokeStyle = strut;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(fx, -34); ctx.lineTo(side * 18, -40);
    ctx.moveTo(fx, -34); ctx.lineTo(side * 88, -44);
    ctx.moveTo(fx, 40); ctx.lineTo(side * 15, 4);
    ctx.moveTo(fx, 40); ctx.lineTo(side * 60, -6);
    ctx.stroke();
  }
  ctx.strokeStyle = strut;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-74, -20); ctx.lineTo(74, 26);
  ctx.moveTo(74, -20); ctx.lineTo(-74, 26);
  ctx.stroke();

  // Main wing with dihedral, tapered tips and a shaded leading edge.
  const wingY = -52;
  ctx.beginPath();
  ctx.moveTo(-208, wingY - 8);
  ctx.quadraticCurveTo(-110, wingY - 20, 0, wingY - 20);
  ctx.quadraticCurveTo(110, wingY - 20, 208, wingY - 8);
  ctx.lineTo(200, wingY + 18);
  ctx.quadraticCurveTo(100, wingY + 8, 0, wingY + 7);
  ctx.quadraticCurveTo(-100, wingY + 8, -200, wingY + 18);
  ctx.closePath();
  const wingGrad = ctx.createLinearGradient(0, wingY - 20, 0, wingY + 18);
  wingGrad.addColorStop(0, '#fffaf0');
  wingGrad.addColorStop(0.55, cream);
  wingGrad.addColorStop(1, creamShade);
  ctx.fillStyle = wingGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,50,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const side of [-1, 1]) {
    // Red tip cap following the taper.
    ctx.beginPath();
    ctx.moveTo(side * 208, wingY - 8);
    ctx.quadraticCurveTo(side * 176, wingY - 14, side * 152, wingY - 15);
    ctx.lineTo(side * 152, wingY + 13);
    ctx.quadraticCurveTo(side * 180, wingY + 16, side * 200, wingY + 18);
    ctx.closePath();
    ctx.fillStyle = red;
    ctx.fill();
    // Roundel.
    ctx.beginPath();
    ctx.arc(side * 116, wingY - 2, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#1d6f8e';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 116, wingY - 2, 8, 0, Math.PI * 2);
    ctx.fillStyle = cream;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 116, wingY - 2, 3.8, 0, Math.PI * 2);
    ctx.fillStyle = red;
    ctx.fill();
    // Aileron, deflected against the bank so the turn reads mechanically.
    const deflect = side * p.roll * 7;
    ctx.strokeStyle = 'rgba(120,90,50,0.65)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(side * 76, wingY + 7 + deflect * 0.3);
    ctx.lineTo(side * 150, wingY + 12 + deflect);
    ctx.stroke();
    // Wing struts down to the floats.
    ctx.strokeStyle = strut;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(side * 96, wingY + 10);
    ctx.lineTo(side * 74, -6);
    ctx.stroke();
  }
  ctx.fillStyle = redDark;
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MAIL', -56, wingY + 3);
  ctx.fillText('POST', 56, wingY + 3);

  // Fuselage: wider hull, shaded sides, spine cheatline.
  ctx.beginPath();
  ctx.moveTo(-30, 78);
  ctx.quadraticCurveTo(-38, 14, -28, -34);
  ctx.quadraticCurveTo(-22, -76, -14, -96);
  ctx.lineTo(14, -96);
  ctx.quadraticCurveTo(22, -76, 28, -34);
  ctx.quadraticCurveTo(38, 14, 30, 78);
  ctx.quadraticCurveTo(0, 90, -30, 78);
  ctx.closePath();
  const bodyGrad = ctx.createLinearGradient(-38, 0, 38, 0);
  bodyGrad.addColorStop(0, '#d9c08e');
  bodyGrad.addColorStop(0.32, cream);
  bodyGrad.addColorStop(0.62, '#fffaf0');
  bodyGrad.addColorStop(1, creamShade);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,50,0.45)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-7, 84);
  ctx.quadraticCurveTo(-10, 0, -6, -92);
  ctx.lineTo(6, -92);
  ctx.quadraticCurveTo(10, 0, 7, 84);
  ctx.quadraticCurveTo(0, 89, -7, 84);
  ctx.closePath();
  ctx.fillStyle = red;
  ctx.fill();
  // Parcel hatch behind the wing.
  ctx.strokeStyle = 'rgba(120,90,50,0.6)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-16, 26, 32, 32);
  ctx.fillStyle = '#8a6a34';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillText('MAIL', 0, 46);

  // Canopy: framed glasshouse, not an egg.
  ctx.beginPath();
  ctx.moveTo(-16, -6);
  ctx.quadraticCurveTo(-19, -38, -10, -58);
  ctx.quadraticCurveTo(0, -66, 10, -58);
  ctx.quadraticCurveTo(19, -38, 16, -6);
  ctx.quadraticCurveTo(0, 0, -16, -6);
  ctx.closePath();
  const glass = ctx.createLinearGradient(-16, -62, 16, -4);
  glass.addColorStop(0, '#cdeefb');
  glass.addColorStop(0.45, '#4d8fb5');
  glass.addColorStop(1, '#1d4e6e');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.strokeStyle = redDark;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(20,40,60,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-17, -30); ctx.lineTo(17, -30);
  ctx.moveTo(0, -62); ctx.lineTo(0, -4);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-7, -44, 4.5, 11, 0.25, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fill();

  // Tailplane with elevator line, nearest the camera.
  ctx.beginPath();
  ctx.moveTo(-104, 72);
  ctx.quadraticCurveTo(0, 56, 104, 72);
  ctx.lineTo(97, 94);
  ctx.quadraticCurveTo(0, 82, -97, 94);
  ctx.closePath();
  ctx.fillStyle = cream;
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,50,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 104, 72);
    ctx.lineTo(side * 76, 66);
    ctx.lineTo(side * 76, 86);
    ctx.lineTo(side * 97, 94);
    ctx.closePath();
    ctx.fillStyle = red;
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(120,90,50,0.6)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-76, 84 - p.pitch * 10);
  ctx.quadraticCurveTo(0, 76 - p.pitch * 12, 76, 84 - p.pitch * 10);
  ctx.stroke();

  // Fin and rudder rising toward the camera.
  ctx.beginPath();
  ctx.moveTo(-5, 86);
  ctx.quadraticCurveTo(-8, 34, -3, 2);
  ctx.quadraticCurveTo(0, -6, 4, 2);
  ctx.quadraticCurveTo(8, 34, 6, 86);
  ctx.closePath();
  ctx.fillStyle = red;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-4, 44);
  ctx.quadraticCurveTo(0, 24, 5, 44);
  ctx.lineTo(6, 60);
  ctx.lineTo(-4, 60);
  ctx.closePath();
  ctx.fillStyle = cream;
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,20,14,0.6)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(3, 6);
  ctx.quadraticCurveTo(6, 44, 5, 84);
  ctx.stroke();

  // Cowling, spinner and prop: a narrow translucent disc with three
  // blade arcs and pale tips, turning with propAngle.
  ctx.beginPath();
  ctx.ellipse(0, -96, 20, 15, 0, 0, Math.PI * 2);
  ctx.fillStyle = red;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -101, 11, 8, 0, 0, Math.PI * 2);
  ctx.fillStyle = redDark;
  ctx.fill();
  ctx.save();
  ctx.translate(0, -104);
  ctx.beginPath();
  ctx.ellipse(0, 0, 54, 13, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(45,40,38,0.16)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(45,40,38,0.35)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const a = p.propAngle + (i * Math.PI * 2) / 3;
    const bx = Math.cos(a) * 30;
    const by = Math.sin(a) * 7.2;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(Math.sin(a) * 0.2);
    ctx.beginPath();
    ctx.ellipse(0, 0, 21, 3.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(52,45,40,0.55)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(Math.sign(Math.cos(a) || 1) * 17, 0, 4.5, 3.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,214,120,0.8)';
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, 7, 5.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#3a3a3a';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-2, -2, 2.6, 1.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fill();
  ctx.restore();

  // Navigation lights: red left, green right, white tail.
  const blink = Math.sin(G.state.time * 6) > 0.4;
  const nav = (x, y, colour) => {
    ctx.beginPath();
    ctx.arc(x, y, blink ? 5 : 3.4, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  };
  nav(-206, wingY + 4, '#ff3b30');
  nav(206, wingY + 4, '#2ee66b');
  nav(0, 88, '#ffffff');

  ctx.restore();
}

function drawPlaneShadow(ctx, G, cam) {
  const p = G.plane;
  const ground = terrainHeight(G.world, p.x, p.y);
  const agl = Math.max(0, p.alt - ground);
  // Eastern sun throws the shadow west and slightly south, further
  // and fainter the higher the plane flies.
  const pt = cam.project(p.x - agl * 0.35, p.y - agl * 0.12, ground + 0.5);
  if (pt.fwd < 20) return;
  const s = clamp(120 * pt.scale, 8, 170) * clamp(1 + agl / 900, 1, 1.5);
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y, s, s * 0.22, -p.roll * 0.3, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(8,35,55,${clamp(0.36 - agl / 1100, 0.05, 0.36)})`;
  ctx.fill();
}

function drawSpeedLines(ctx, G) {
  const speed = G.plane.speed;
  if (speed < 70) return;
  const alpha = clamp((speed - 70) / 26, 0, 1) * 0.34;
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
  ctx.lineWidth = 2.4;
  const t = G.state.time;
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + Math.sin(t * 3 + i) * 0.05;
    const r0 = 330 + ((i * 53 + Math.floor(t * 900)) % 190);
    const r1 = r0 + 60 + speed;
    const cx = VIEW.w / 2;
    const cy = VIEW.h / 2 - 30;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0 * 1.25, cy + Math.sin(a) * r0 * 0.72);
    ctx.lineTo(cx + Math.cos(a) * r1 * 1.25, cy + Math.sin(a) * r1 * 0.72);
    ctx.stroke();
  }
}

// Render one full scene frame (no HUD; hud.js draws over this).
export function renderScene(ctx, G) {
  const pal = G.palette;
  const cam = makeCamera(G);
  G.cam = cam;
  drawSky(ctx, G, cam, pal);
  drawClouds(ctx, G, cam, pal);
  drawSea(ctx, G, cam, pal);
  drawDistant(ctx, G, cam, pal);

  const islands = G.world.islands
    .map((island) => ({ island, d: cam.depth(island.x, island.y) }))
    .sort((a, b) => b.d - a.d);
  for (const { island } of islands) drawIsland(ctx, G, cam, pal, island);

  drawBoats(ctx, G, cam, pal);
  drawRoad(ctx, G, cam, pal);
  drawHouses(ctx, G, cam, pal);
  drawPalms(ctx, G, cam, pal);
  drawRunway(ctx, G, cam, pal);
  if (G.mode !== 'title') {
    drawDropZone(ctx, G, cam);
    drawRings(ctx, G, cam);
  }
  drawLighthouse(ctx, G, cam, pal);
  drawParcels(ctx, G, cam);
  drawBirds(ctx, G, cam);
  drawPlaneShadow(ctx, G, cam);

  if (G.showPlane !== false) {
    const px = G.planeScreenX ?? VIEW.w / 2;
    const py = G.planeScreenY ?? 452;
    drawPlane(ctx, G, px, py, G.planeScale ?? 1);
  }
  drawSpeedLines(ctx, G);

  // Gentle vignette to seat the frame, built once.
  if (!renderScene.vig) {
    renderScene.vig = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.55, VIEW.w / 2, VIEW.h / 2, VIEW.h * 1.05);
    renderScene.vig.addColorStop(0, 'rgba(10,20,40,0)');
    renderScene.vig.addColorStop(1, 'rgba(10,20,40,0.28)');
  }
  const vig = renderScene.vig;
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}
