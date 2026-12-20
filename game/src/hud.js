// HUD and screens: lit instrument strip with round gauges, big ALT / SPD /
// HDG readouts, compass ribbon, minimap, mission banner, score and combo,
// objective arrow, glide-slope diamond, and the title / pause / crash /
// results screens.

import { CONTROLS, SORTIES, VIEW } from './config.js';
import { glideError, letterGrade, objective } from './flight.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const FONT = 'system-ui, sans-serif';

function panel(ctx, x, y, w, h, radius = 14, fill = 'rgba(16,26,40,0.78)') {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, colour = '#ffffff', align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

// One round brass-rimmed gauge with ticks, needle and a lit face.
function gauge(ctx, cx, cy, r, label, valueText, frac, danger = false) {
  const rim = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.4, r * 0.2, cx, cy, r);
  rim.addColorStop(0, '#e8c884');
  rim.addColorStop(0.75, '#a87f3e');
  rim.addColorStop(1, '#6e5226');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = rim;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.86, 0, Math.PI * 2);
  const face = ctx.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r * 0.9);
  face.addColorStop(0, '#2c3e55');
  face.addColorStop(1, '#101c2c');
  ctx.fillStyle = face;
  ctx.fill();
  // Ticks from -225 degrees to 45 degrees (270 degree sweep).
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const major = i % 5 === 0;
    ctx.strokeStyle = danger && i <= 2 ? '#ff5a4e' : 'rgba(255,240,210,0.9)';
    ctx.lineWidth = major ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68);
    ctx.lineTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = danger ? '#ff5a4e' : '#ffc21f';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * r * 0.16, cy - Math.sin(na) * r * 0.16);
  ctx.lineTo(cx + Math.cos(na) * r * 0.66, cy + Math.sin(na) * r * 0.66);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = '#e8c884';
  ctx.fill();
  text(ctx, label, cx, cy + r * 0.46, r * 0.27, '#ffd98c', 'center', 800);
  text(ctx, valueText, cx, cy + r * 0.72, r * 0.3, '#ffffff', 'center', 800);
}

// Heading dial gauge: the card rotates under a fixed lubber line.
function compassGauge(ctx, cx, cy, r, headingDeg) {
  const rim = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.4, r * 0.2, cx, cy, r);
  rim.addColorStop(0, '#e8c884');
  rim.addColorStop(1, '#6e5226');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = rim;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.86, 0, Math.PI * 2);
  ctx.fillStyle = '#14243a';
  ctx.fill();
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let i = 0; i < 8; i++) {
    const a = (i * 45 - headingDeg - 90) * (Math.PI / 180);
    const x = cx + Math.cos(a) * r * 0.6;
    const y = cy + Math.sin(a) * r * 0.6;
    text(ctx, points[i], x, y + r * 0.11, points[i].length === 1 ? r * 0.34 : r * 0.24,
      points[i] === 'N' ? '#ff7a5e' : '#ffe9bd', 'center', 800);
  }
  // Fixed aircraft symbol and lubber line.
  ctx.strokeStyle = '#ffc21f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.84);
  ctx.lineTo(cx, cy - r * 0.66);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.3, cy + r * 0.12);
  ctx.lineTo(cx + r * 0.3, cy + r * 0.12);
  ctx.moveTo(cx, cy - r * 0.3);
  ctx.lineTo(cx, cy + r * 0.34);
  ctx.stroke();
}

function drawInstrumentStrip(ctx, G) {
  const p = G.plane;
  const y = 598;
  const grad = ctx.createLinearGradient(0, y, 0, VIEW.h);
  grad.addColorStop(0, 'rgba(38,30,24,0.94)');
  grad.addColorStop(0.12, 'rgba(24,20,17,0.96)');
  grad.addColorStop(1, 'rgba(12,11,10,0.98)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, y, VIEW.w, VIEW.h - y);
  ctx.fillStyle = '#c9a45c';
  ctx.fillRect(0, y, VIEW.w, 3);
  // Rivets along the brass rail.
  ctx.fillStyle = '#8a6c34';
  for (let x = 26; x < VIEW.w; x += 64) {
    ctx.beginPath();
    ctx.arc(x, y + 10, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const knots = Math.round(p.speed * 1.94);
  const headingDeg = ((p.heading * 180) / Math.PI % 360 + 360) % 360;
  const cy = y + 64;
  gauge(ctx, 92, cy, 46, 'SPD KT', String(knots), knots / 190);
  gauge(ctx, 212, cy, 46, 'ALT M', String(Math.max(0, Math.round(p.alt))), p.alt / 620);
  compassGauge(ctx, 332, cy, 46, headingDeg);
  gauge(ctx, 452, cy, 46, 'FUEL', `${Math.round(p.fuel)}%`, p.fuel / 100, p.fuel < 22);
  gauge(ctx, 572, cy, 46, 'HULL', `${Math.round(p.hull)}%`, p.hull / 100, p.hull < 35);

  // Big digital readouts: ALT, SPD, HDG, readable at a glance.
  panel(ctx, 648, y + 18, 372, 92, 12, 'rgba(10,22,34,0.92)');
  const cols = [
    ['ALT', `${Math.max(0, Math.round(p.alt))}`, 'M'],
    ['SPD', `${knots}`, 'KT'],
    ['HDG', `${String(Math.round(headingDeg)).padStart(3, '0')}`, 'DEG'],
  ];
  cols.forEach(([label, value, unit], i) => {
    const x = 648 + 22 + i * 124;
    text(ctx, label, x, y + 44, 17, '#8fd8e8', 'left', 800);
    text(ctx, value, x, y + 88, 40, '#ffffff', 'left', 800);
    text(ctx, unit, x + ctx.measureText(value).width + 6, y + 88, 15, '#8fd8e8', 'left', 700);
    if (i < 2) {
      ctx.fillStyle = 'rgba(143,216,232,0.25)';
      ctx.fillRect(x + 104, y + 30, 2, 68);
    }
  });

  // Throttle lever in its slot.
  const lx = 1096;
  panel(ctx, lx - 34, y + 18, 150, 92, 12, 'rgba(10,22,34,0.92)');
  text(ctx, 'THROTTLE', lx + 41, y + 40, 15, '#ffd98c', 'center', 800);
  ctx.fillStyle = '#05090f';
  ctx.beginPath();
  ctx.roundRect(lx + 28, y + 50, 26, 48, 8);
  ctx.fill();
  const knobY = y + 92 - p.throttle * 38;
  ctx.strokeStyle = '#c9a45c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(lx + 41, y + 96);
  ctx.lineTo(lx + 41, knobY);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(lx + 41, knobY, 21, 11, 0, 0, Math.PI * 2);
  const knob = ctx.createRadialGradient(lx + 34, knobY - 4, 2, lx + 41, knobY, 22);
  knob.addColorStop(0, '#ff8a76');
  knob.addColorStop(1, '#b02a1e');
  ctx.fillStyle = knob;
  ctx.fill();
  text(ctx, `${Math.round(p.throttle * 100)}%`, lx + 96, y + 84, 24, '#ffffff', 'left', 800);
}

function drawCompassRibbon(ctx, G) {
  const headingDeg = ((G.plane.heading * 180) / Math.PI % 360 + 360) % 360;
  const x0 = 400;
  const w = 480;
  panel(ctx, x0, 14, w, 46, 12);
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x0 + 4, 16, w - 8, 42, 10);
  ctx.clip();
  for (let d = -75; d <= 75; d += 5) {
    const deg = ((Math.round((headingDeg + d) / 5) * 5) % 360 + 360) % 360;
    const offset = ((deg - headingDeg + 540) % 360) - 180;
    const x = x0 + w / 2 + offset * 3.1;
    if (x < x0 + 8 || x > x0 + w - 8) continue;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? '#ffd98c' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = major ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(x, 48);
    ctx.lineTo(x, major ? 36 : 42);
    ctx.stroke();
    if (names[deg]) text(ctx, names[deg], x, 33, 17, deg === 0 ? '#ff7a5e' : '#ffffff', 'center', 800);
    else if (deg % 30 === 0) text(ctx, String(deg / 10), x, 33, 13, 'rgba(255,255,255,0.75)', 'center', 700);
  }
  ctx.restore();
  // Centre marker and numeric heading.
  ctx.fillStyle = '#ffc21f';
  ctx.beginPath();
  ctx.moveTo(x0 + w / 2 - 8, 14);
  ctx.lineTo(x0 + w / 2 + 8, 14);
  ctx.lineTo(x0 + w / 2, 26);
  ctx.closePath();
  ctx.fill();
  text(ctx, `${String(Math.round(headingDeg)).padStart(3, '0')} DEG`, x0 + w / 2, 78, 16, '#ffe9bd', 'center', 800);
}

function drawBannerAndScore(ctx, G) {
  const st = G.state;
  panel(ctx, 16, 14, 356, 92, 14);
  text(ctx, `SORTIE ${st.sortie.id} - ${st.sortie.name.toUpperCase()}`, 34, 44, 19, '#ffd98c', 'left', 800);
  const obj = objective(G);
  const task = st.phase === 'approach'
    ? 'Final approach: land on runway 36'
    : st.phase === 'landed' ? 'Sortie complete'
      : st.phase === 'crashed' ? 'Sortie lost'
        : `Thread ${obj.label.toLowerCase()} - ${Math.round(obj.dist)} m`;
  text(ctx, task, 34, 72, 18, '#ffffff', 'left', 700);
  // Ring pips.
  G.world.rings.forEach((ring, i) => {
    const x = 40 + i * 24;
    ctx.beginPath();
    ctx.arc(x, 92, 8, 0, Math.PI * 2);
    ctx.fillStyle = ring.done ? '#3fe08a'
      : i === st.ringIndex && st.phase === 'rings' ? '#ffc21f' : 'rgba(255,255,255,0.22)';
    ctx.fill();
    if (ring.kind === 'fuel' && !ring.done) {
      text(ctx, 'F', x, 96, 10, '#0c2c1c', 'center', 800);
    }
  });

  panel(ctx, 920, 14, 344, 92, 14);
  text(ctx, 'SCORE', 944, 42, 15, '#8fd8e8', 'left', 800);
  text(ctx, String(st.score), 944, 80, 36, '#ffffff', 'left', 800);
  const mins = Math.floor(st.time / 60);
  const secs = Math.floor(st.time % 60);
  text(ctx, `${mins}:${String(secs).padStart(2, '0')}`, 1240, 44, 20, '#ffe9bd', 'right', 800);
  if (st.combo >= 2) {
    const pulse = 1 + Math.sin(G.state.time * 7) * 0.06;
    text(ctx, `COMBO x${st.combo}`, 1240, 80, Math.round(26 * pulse), '#ffc21f', 'right', 800);
  } else {
    text(ctx, `RINGS ${st.ringsHit}/${G.world.rings.length}`, 1240, 80, 19, '#cfe8f5', 'right', 800);
  }
}

function drawMinimap(ctx, G) {
  const x = 1086;
  const y = 122;
  const s = 178;
  panel(ctx, x, y, s, s, 14, 'rgba(12,34,52,0.82)');
  const toMap = (wx, wy) => [
    x + ((wx + 1500) / 3000) * s,
    y + s - ((wy + 2000) / 4400) * s,
  ];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, s - 6, s - 6, 12);
  ctx.clip();
  ctx.fillStyle = 'rgba(24,90,120,0.85)';
  ctx.fillRect(x, y, s, s);
  for (const island of G.world.islands) {
    const [mx, my] = toMap(island.x, island.y);
    ctx.beginPath();
    ctx.ellipse(mx, my, (island.rx / 3000) * s, (island.ry / 4400) * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#57a75a';
    ctx.fill();
    ctx.strokeStyle = '#f2d492';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  // Runway tick and drop zone.
  const [rx, ry] = toMap(G.world.runway.x, -1510);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(rx - 2, ry - 9, 4, 18);
  const [dx, dy] = toMap(G.world.dropZone.x, G.world.dropZone.y);
  ctx.strokeStyle = '#ffb040';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(dx, dy, 8, 0, Math.PI * 2);
  ctx.stroke();
  // Route line through the rings, then the rings themselves.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  G.world.rings.forEach((ring, i) => {
    const [mx, my] = toMap(ring.x, ring.y);
    if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  // Rings: gold is next, green is fuel, faint are later.
  G.world.rings.forEach((ring, i) => {
    const [mx, my] = toMap(ring.x, ring.y);
    ctx.beginPath();
    ctx.arc(mx, my, i === G.state.ringIndex && G.state.phase === 'rings' ? 6 : 4, 0, Math.PI * 2);
    ctx.fillStyle = ring.done ? 'rgba(63,224,138,0.5)'
      : ring.kind === 'fuel' ? '#3fe08a'
        : i === G.state.ringIndex ? '#ffc21f' : 'rgba(255,255,255,0.65)';
    ctx.fill();
  });
  // Plane arrow.
  const [px, py] = toMap(G.plane.x, G.plane.y);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(G.plane.heading);
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(6, 8);
  ctx.lineTo(0, 4);
  ctx.lineTo(-6, 8);
  ctx.closePath();
  ctx.fillStyle = '#ff5040';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  text(ctx, 'ARCHIPELAGO', x + s / 2, y + s + 20, 13, '#cfe8f5', 'center', 800);
  text(ctx, 'N', x + s - 16, y + 22, 15, '#ffd98c', 'center', 800);
}

// Arrow and distance to the objective when it is off the nose.
function drawObjectiveArrow(ctx, G) {
  const st = G.state;
  if (st.phase !== 'rings' && st.phase !== 'approach') return;
  const obj = objective(G);
  const cx = VIEW.w / 2;
  const cy = 150;
  const onNose = Math.abs(obj.relBearing) < 0.42;
  if (!onNose) {
    const a = obj.relBearing - Math.PI / 2;
    const ax = cx + Math.cos(a) * 118;
    const ay = cy + Math.sin(a) * 62;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(15, 12);
    ctx.lineTo(0, 4);
    ctx.lineTo(-15, 12);
    ctx.closePath();
    ctx.fillStyle = '#ffc21f';
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,45,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  const altArrow = st.phase !== 'rings' ? '' : obj.altDiff > 12 ? ' climb' : obj.altDiff < -12 ? ' descend' : '';
  panel(ctx, cx - 128, 100, 256, 36, 18, 'rgba(16,26,40,0.72)');
  text(ctx, `${obj.label}  ${Math.round(obj.dist)} m${altArrow}`, cx, 124, 17, '#ffe9bd', 'center', 800);
}

function drawGlideDiamond(ctx, G) {
  if (G.state.phase !== 'approach') return;
  if (G.state.approachStage === 'gate') {
    // Not lined up yet: the objective arrow routes via the approach gate.
    panel(ctx, VIEW.w / 2 - 282, 148, 564, 40, 20, 'rgba(16,26,40,0.78)');
    text(ctx, 'Fly to the approach gate, then turn final for runway 36', VIEW.w / 2, 175, 18, '#ffd98c', 'center', 800);
    return;
  }
  const { dist, error } = glideError(G);
  const x = 1018;
  const cy = 330;
  panel(ctx, x - 34, cy - 128, 68, 256, 14, 'rgba(16,26,40,0.72)');
  text(ctx, 'GLIDE', x, cy - 102, 14, '#8fd8e8', 'center', 800);
  // Centre bracket: diamond inside it means on the glide path.
  ctx.strokeStyle = '#3fe08a';
  ctx.lineWidth = 2.6;
  ctx.strokeRect(x - 17, cy - 17, 34, 34);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x, cy - 88);
  ctx.lineTo(x, cy + 88);
  ctx.stroke();
  const dy = clamp(-error * 1.15, -84, 84);
  ctx.save();
  ctx.translate(x, cy + dy);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = Math.abs(error) < 15 ? '#3fe08a' : '#ffc21f';
  ctx.fillRect(-11, -11, 22, 22);
  ctx.strokeStyle = 'rgba(20,30,45,0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-11, -11, 22, 22);
  ctx.restore();
  text(ctx, `${Math.round(dist)} m`, x, cy + 116, 15, '#ffffff', 'center', 800);
  const call = Math.abs(error) < 15 ? 'ON GLIDE PATH - floats down, gentle'
    : error > 0 ? 'TOO HIGH - ease the throttle back' : 'TOO LOW - add power, nose up';
  panel(ctx, VIEW.w / 2 - 252, 148, 504, 40, 20, 'rgba(16,26,40,0.78)');
  text(ctx, call, VIEW.w / 2, 175, 19, Math.abs(error) < 15 ? '#7df0ae' : '#ffd98c', 'center', 800);
}

function drawMessage(ctx, G) {
  const st = G.state;
  if (st.planeStalled) return;
  if (st.messageTimer <= 0 || !st.message) return;
  const colour = st.messageKind === 'good' ? '#7df0ae' : st.messageKind === 'warn' ? '#ffb09a' : '#ffe9bd';
  ctx.font = `800 25px ${FONT}`;
  const w = ctx.measureText(st.message).width + 52;
  panel(ctx, VIEW.w / 2 - w / 2, 146, w, 46, 23, 'rgba(16,26,40,0.8)');
  text(ctx, st.message, VIEW.w / 2, 178, 25, colour, 'center', 800);
}

function drawStallWarning(ctx, G) {
  if (!G.plane.stalled) return;
  if (Math.sin(G.state.time * 10) < -0.25) return;
  panel(ctx, VIEW.w / 2 - 170, 238, 340, 52, 14, 'rgba(140,24,16,0.88)');
  text(ctx, 'STALL', VIEW.w / 2, 274, 34, '#ffffff', 'center', 800);
}

// Full flying HUD.
export function drawHud(ctx, G) {
  drawCompassRibbon(ctx, G);
  drawBannerAndScore(ctx, G);
  drawMinimap(ctx, G);
  drawObjectiveArrow(ctx, G);
  drawGlideDiamond(ctx, G);
  drawMessage(ctx, G);
  drawStallWarning(ctx, G);
  drawInstrumentStrip(ctx, G);
  if (G.muted) text(ctx, 'MUTED (M)', 34, 580, 15, 'rgba(255,255,255,0.75)', 'left', 800);
}

export function drawTitle(ctx, G) {
  // Soft shade on the left so the panel text stays readable over the sea.
  const shade = ctx.createLinearGradient(0, 0, 760, 0);
  shade.addColorStop(0, 'rgba(10,22,38,0.72)');
  shade.addColorStop(1, 'rgba(10,22,38,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 780, VIEW.h);

  text(ctx, 'TIDEWATER POST', 64, 108, 62, '#ffffff', 'left', 800);
  ctx.fillStyle = '#ffc21f';
  ctx.fillRect(66, 126, 300, 5);
  text(ctx, 'Mail runs over a dawn archipelago.', 66, 162, 23, '#ffe9bd', 'left', 700);
  text(ctx, 'Thread the rings, drop the parcel, land her home.', 66, 192, 19, 'rgba(255,255,255,0.88)', 'left', 600);

  // Sortie select cards.
  SORTIES.forEach((sortie, i) => {
    const y = 222 + i * 86;
    const selected = G.state.sortie.id === sortie.id;
    panel(ctx, 64, y, 520, 74, 14, selected ? 'rgba(255,194,31,0.92)' : 'rgba(16,26,40,0.78)');
    text(ctx, `${sortie.id}`, 92, y + 50, 36, selected ? '#3a2a08' : '#ffc21f', 'center', 800);
    text(ctx, sortie.name, 128, y + 32, 24, selected ? '#2c2006' : '#ffffff', 'left', 800);
    text(ctx, sortie.brief, 128, y + 58, 16, selected ? '#5a4510' : 'rgba(255,255,255,0.82)', 'left', 600);
    text(ctx, `${sortie.route.length} RINGS`, 560, y + 32, 15, selected ? '#5a4510' : '#8fd8e8', 'right', 800);
  });

  // Controls.
  const cy = 496;
  text(ctx, 'CONTROLS', 66, cy, 16, '#ffd98c', 'left', 800);
  CONTROLS.forEach(([key, what], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 66 + col * 322;
    const y = cy + 28 + row * 27;
    text(ctx, key, x, y, 16, '#ffffff', 'left', 800);
    if (what) text(ctx, what, x + 162, y, 15, 'rgba(255,255,255,0.78)', 'left', 600);
  });

  const pulse = 0.72 + 0.28 * Math.sin(G.state.time * 3.4);
  ctx.globalAlpha = pulse;
  panel(ctx, 64, 628, 520, 54, 27, 'rgba(214,60,46,0.95)');
  text(ctx, 'PRESS ENTER TO FLY', 324, 664, 25, '#ffffff', 'center', 800);
  ctx.globalAlpha = 1;
}

export function drawPaused(ctx, G) {
  ctx.fillStyle = 'rgba(8,16,28,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, VIEW.w / 2 - 250, 238, 500, 220, 20, 'rgba(16,26,40,0.92)');
  text(ctx, 'PAUSED', VIEW.w / 2, 316, 46, '#ffffff', 'center', 800);
  text(ctx, `${G.state.sortie.name} - score ${G.state.score}`, VIEW.w / 2, 356, 20, '#ffe9bd', 'center', 700);
  text(ctx, 'P resume    R restart    1/2/3 sortie', VIEW.w / 2, 404, 18, 'rgba(255,255,255,0.85)', 'center', 700);
}

export function drawResults(ctx, G) {
  const st = G.state;
  const crashed = st.phase === 'crashed';
  ctx.fillStyle = crashed ? 'rgba(40,12,10,0.5)' : 'rgba(8,24,30,0.45)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, VIEW.w / 2 - 330, 118, 660, 452, 22, 'rgba(16,26,40,0.94)');
  text(ctx, crashed ? 'SHE IS DOWN' : `LANDING: ${st.landingGrade.toUpperCase()}`,
    VIEW.w / 2, 182, 42, crashed ? '#ff9a86' : '#7df0ae', 'center', 800);
  text(ctx, crashed ? st.crashReason : st.landingNote, VIEW.w / 2, 218, 19, '#ffe9bd', 'center', 700);

  const mins = Math.floor(st.time / 60);
  const secs = Math.floor(st.time % 60);
  const rows = [
    ['Rings threaded', `${st.ringsHit} / ${G.world.rings.length}`],
    ['Dead-centre hits', String(st.centreHits)],
    ['Best combo', `x${Math.max(1, st.bestCombo)}`],
    ['Parcel bonus', st.parcelBonus ? `+${st.parcelBonus}` : 'none'],
    ['Hull remaining', `${Math.round(G.plane.hull)}%`],
    ['Sortie time', `${mins}:${String(secs).padStart(2, '0')}`],
  ];
  rows.forEach(([label, value], i) => {
    const y = 266 + i * 38;
    text(ctx, label, VIEW.w / 2 - 240, y, 20, 'rgba(255,255,255,0.82)', 'left', 600);
    text(ctx, value, VIEW.w / 2 + 120, y, 20, '#ffffff', 'right', 800);
  });
  // Letter grade medallion.
  const grade = letterGrade(st);
  ctx.beginPath();
  ctx.arc(VIEW.w / 2 + 218, 330, 62, 0, Math.PI * 2);
  ctx.fillStyle = grade === 'S' || grade === 'A' ? '#ffc21f' : grade === 'F' ? '#8e3a30' : '#2c6e8e';
  ctx.fill();
  ctx.strokeStyle = '#ffe9bd';
  ctx.lineWidth = 4;
  ctx.stroke();
  text(ctx, grade, VIEW.w / 2 + 218, 356, 72, '#ffffff', 'center', 800);
  text(ctx, 'GRADE', VIEW.w / 2 + 218, 420, 15, '#ffd98c', 'center', 800);

  text(ctx, 'FINAL SCORE', VIEW.w / 2 - 240, 524, 16, '#8fd8e8', 'left', 800);
  text(ctx, String(st.score), VIEW.w / 2 + 120, 532, 42, '#ffffff', 'right', 800);
  text(ctx, 'ENTER fly again    1/2/3 change sortie', VIEW.w / 2, 606, 19, '#ffe9bd', 'center', 800);
}
