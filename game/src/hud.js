// HUD and screens: clean open-world layout, circular rotating minimap,
// cash-style score, location card, objective arrow, glide-slope diamond,
// and the title / pause / crash / results screens.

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

// Clean open-world HUD: slim compass, objective top-left, cash-style
// score top-right, circular rotating minimap bottom-left with fuel and
// hull arcs, location card bottom-right. No instrument strip: the scene
// owns the frame.
function shadowText(ctx, str, x, y, size, colour = '#ffffff', align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.fillStyle = 'rgba(8,18,30,0.72)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

function drawCompassSlim(ctx, G) {
  const headingDeg = ((G.plane.heading * 180) / Math.PI % 360 + 360) % 360;
  const cx = VIEW.w / 2;
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx - 230, 10, 460, 34, 17);
  ctx.fillStyle = 'rgba(10,22,36,0.42)';
  ctx.fill();
  ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round((headingDeg + d) / 5) * 5) % 360 + 360) % 360;
    const offset = ((deg - headingDeg + 540) % 360) - 180;
    const x = cx + offset * 3.2;
    if (names[deg]) shadowText(ctx, names[deg], x, 33, 16, deg === 0 ? '#ff8a76' : '#ffffff', 'center', 800);
    else {
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(x - 1, 30, 2, deg % 30 === 0 ? 9 : 5);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffc21f';
  ctx.beginPath();
  ctx.moveTo(cx - 7, 8); ctx.lineTo(cx + 7, 8); ctx.lineTo(cx, 18); ctx.closePath();
  ctx.fill();
}

function drawObjectiveTopLeft(ctx, G) {
  const st = G.state;
  shadowText(ctx, `SORTIE ${st.sortie.id} - ${st.sortie.name.toUpperCase()}`, 30, 42, 20, '#ffd98c', 'left', 800);
  const obj = objective(G);
  const task = st.phase === 'approach' ? 'Final approach: land on runway 36'
    : st.phase === 'landed' ? 'Sortie complete'
      : st.phase === 'crashed' ? 'Sortie lost'
        : `Thread ${obj.label.toLowerCase()} - ${Math.round(obj.dist)} m`;
  shadowText(ctx, task, 30, 70, 19, '#ffffff', 'left', 700);
  G.world.rings.forEach((ring, i) => {
    const x = 38 + i * 24;
    ctx.beginPath();
    ctx.arc(x, 92, 8, 0, Math.PI * 2);
    ctx.fillStyle = ring.done ? '#3fe08a'
      : i === st.ringIndex && st.phase === 'rings' ? '#ffc21f' : 'rgba(255,255,255,0.30)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,18,30,0.6)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    if (ring.kind === 'fuel' && !ring.done) text(ctx, 'F', x, 96, 10, '#0c2c1c', 'center', 800);
  });
}

function drawScoreTopRight(ctx, G) {
  const st = G.state;
  const mins = Math.floor(st.time / 60);
  const secs = Math.floor(st.time % 60);
  shadowText(ctx, `${mins}:${String(secs).padStart(2, '0')}`, 1250, 40, 21, '#ffffff', 'right', 700);
  shadowText(ctx, `$${st.score.toLocaleString('en-US')}`, 1250, 80, 40, '#7df0ae', 'right', 800);
  if (st.combo >= 2) {
    const pulse = 1 + Math.sin(G.state.time * 7) * 0.06;
    shadowText(ctx, `COMBO x${st.combo}`, 1250, 112, Math.round(25 * pulse), '#ffc21f', 'right', 800);
  } else {
    shadowText(ctx, `RINGS ${st.ringsHit}/${G.world.rings.length}`, 1250, 110, 18, '#ffffff', 'right', 700);
  }
}

// Circular minimap, rotating with heading, plane centred. Fuel and hull
// ride as arcs on the rim.
function drawCircularMinimap(ctx, G) {
  const cx = 118;
  const cy = 586;
  const r = 88;
  const range = 3400; // metres across the dial
  const scale = (r * 2) / range;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8,18,30,0.78)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#0d4d73';
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const toMap = (wx, wy) => {
    const dx = (wx - G.plane.x) * scale;
    const dy = (wy - G.plane.y) * scale;
    const c = Math.cos(-G.plane.heading);
    const sn = Math.sin(-G.plane.heading);
    return [cx + dx * c - dy * sn, cy - (dx * sn + dy * c)];
  };
  for (const island of G.world.islands) {
    const [mx, my] = toMap(island.x, island.y);
    ctx.beginPath();
    ctx.ellipse(mx, my, island.rx * scale, island.ry * scale, -G.plane.heading, 0, Math.PI * 2);
    ctx.fillStyle = island.kind === 'village' ? '#8a9a5b' : '#3f9e4d';
    ctx.fill();
    ctx.strokeStyle = '#f2d492';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  // Town streets hint and village marker.
  const [vx, vy] = toMap(G.world.dropZone.x, G.world.dropZone.y);
  ctx.strokeStyle = '#ffb040';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(vx, vy, 8, 0, Math.PI * 2); ctx.stroke();
  shadowText(ctx, 'VILLAGE', vx, vy - 13, 10, '#ffd98c', 'center', 800);
  const [rx, ry] = toMap(G.world.runway.x, -1510);
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(-G.plane.heading);
  ctx.fillRect(-2, -10, 4, 20);
  ctx.restore();
  G.world.rings.forEach((ring, i) => {
    const [mx, my] = toMap(ring.x, ring.y);
    if (Math.hypot(mx - cx, my - cy) > r - 6) return;
    ctx.beginPath();
    ctx.arc(mx, my, i === G.state.ringIndex && G.state.phase === 'rings' ? 6 : 4, 0, Math.PI * 2);
    ctx.fillStyle = ring.done ? 'rgba(63,224,138,0.5)'
      : ring.kind === 'fuel' ? '#3fe08a'
        : i === G.state.ringIndex ? '#ffc21f' : 'rgba(255,255,255,0.7)';
    ctx.fill();
  });
  // North tick on the rim.
  const [nx, ny] = [cx + Math.sin(-G.plane.heading) * (r - 12), cy - Math.cos(-G.plane.heading) * (r - 12)];
  shadowText(ctx, 'N', nx, ny + 5, 14, '#ffd98c', 'center', 800);
  ctx.restore();
  // Plane blip, always pointing up the dial.
  ctx.beginPath();
  ctx.moveTo(cx, cy - 11);
  ctx.lineTo(cx + 7, cy + 9);
  ctx.lineTo(cx, cy + 4);
  ctx.lineTo(cx - 7, cy + 9);
  ctx.closePath();
  ctx.fillStyle = '#ff5040';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Rim arcs: fuel left, hull right.
  const arc = (frac, colour, flip) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r + 5, Math.PI * 0.5 + flip * 0.25, Math.PI * 0.5 + flip * (0.25 + clamp(frac, 0, 1) * 2.2), flip < 0);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 5;
    ctx.stroke();
  };
  arc(G.plane.fuel / 100, G.plane.fuel < 22 ? '#ff5a4e' : '#ffc21f', 1);
  arc(G.plane.hull / 100, G.plane.hull < 35 ? '#ff5a4e' : '#3fe08a', -1);
  shadowText(ctx, `FUEL ${Math.round(G.plane.fuel)}%`, cx - r - 2, cy + r + 20, 13, '#ffd98c', 'left', 800);
  shadowText(ctx, `HULL ${Math.round(G.plane.hull)}%`, cx + r + 2, cy + r + 22, 13, '#7df0ae', 'right', 800);
}

const AREA_NAMES = {
  home: 'Home Strip', lighthouse: 'Lighthouse Point', harbour: 'Harbour Town',
  palm: 'Palm Hills', east: 'East Reach', west: 'West Hills', middle: 'Middle Island',
  'far-east': 'Far East Palms', 'far-west': 'Far West Hills', 'far-north': 'North Palms',
  speck: 'Speck Cay', speck2: 'Speck Cay East',
};

// Location title card bottom-right plus flight readouts, clean white type.
function drawLocationCard(ctx, G) {
  const p = G.plane;
  let nearest = null;
  let best = Infinity;
  for (const island of G.world.islands) {
    const d = Math.hypot(p.x - island.x, p.y - island.y);
    if (d < best) { best = d; nearest = island; }
  }
  const area = best < 900 ? (AREA_NAMES[nearest.name] || 'The Archipelago') : 'Open Water';
  const shade = ctx.createLinearGradient(860, 560, 1280, 720);
  shade.addColorStop(0, 'rgba(8,18,30,0)');
  shade.addColorStop(1, 'rgba(8,18,30,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(860, 560, 420, 160);
  shadowText(ctx, area, 1250, 648, 34, '#ffffff', 'right', 800);
  shadowText(ctx, G.state.sortie.name, 1250, 676, 17, '#ffd98c', 'right', 700);
  const knots = Math.round(p.speed * 1.94);
  shadowText(ctx, `${knots} KT   ${Math.max(0, Math.round(p.alt))} M   THR ${Math.round(p.throttle * 100)}%`,
    1250, 702, 17, '#ffffff', 'right', 700);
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
  panel(ctx, VIEW.w / 2 - w / 2, 196, w, 46, 23, 'rgba(16,26,40,0.8)');
  text(ctx, st.message, VIEW.w / 2, 228, 25, colour, 'center', 800);
}

function drawStallWarning(ctx, G) {
  if (!G.plane.stalled) return;
  if (Math.sin(G.state.time * 10) < -0.25) return;
  panel(ctx, VIEW.w / 2 - 170, 238, 340, 52, 14, 'rgba(140,24,16,0.88)');
  text(ctx, 'STALL', VIEW.w / 2, 274, 34, '#ffffff', 'center', 800);
}

// Full flying HUD.
export function drawHud(ctx, G) {
  drawCompassSlim(ctx, G);
  drawObjectiveTopLeft(ctx, G);
  drawScoreTopRight(ctx, G);
  drawObjectiveArrow(ctx, G);
  drawGlideDiamond(ctx, G);
  drawMessage(ctx, G);
  drawStallWarning(ctx, G);
  drawCircularMinimap(ctx, G);
  drawLocationCard(ctx, G);
  if (G.muted) shadowText(ctx, 'MUTED (M)', 30, 486, 15, 'rgba(255,255,255,0.85)', 'left', 800);
}

export function drawTitle(ctx, G) {
  // Soft shade on the left so the panel text stays readable over the sea.
  const shade = ctx.createLinearGradient(0, 0, 760, 0);
  shade.addColorStop(0, 'rgba(10,22,38,0.72)');
  shade.addColorStop(1, 'rgba(10,22,38,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 780, VIEW.h);

  shadowText(ctx, 'TIDEWATER', 64, 96, 74, '#ffffff', 'left', 800);
  shadowText(ctx, 'POST', 64, 166, 74, '#ffc21f', 'left', 800);
  ctx.fillStyle = '#ff5040';
  ctx.fillRect(66, 182, 340, 6);
  shadowText(ctx, 'Mail runs over a sunlit archipelago.', 66, 218, 23, '#ffe9bd', 'left', 700);
  shadowText(ctx, 'Thread the rings, drop the parcel, land her home.', 66, 246, 19, 'rgba(255,255,255,0.92)', 'left', 600);

  // Sortie select cards.
  SORTIES.forEach((sortie, i) => {
    const y = 268 + i * 80;
    const selected = G.state.sortie.id === sortie.id;
    panel(ctx, 64, y, 520, 74, 14, selected ? 'rgba(255,194,31,0.92)' : 'rgba(16,26,40,0.78)');
    text(ctx, `${sortie.id}`, 92, y + 50, 36, selected ? '#3a2a08' : '#ffc21f', 'center', 800);
    text(ctx, sortie.name, 128, y + 32, 24, selected ? '#2c2006' : '#ffffff', 'left', 800);
    text(ctx, sortie.brief, 128, y + 58, 16, selected ? '#5a4510' : 'rgba(255,255,255,0.82)', 'left', 600);
    text(ctx, `${sortie.route.length} RINGS`, 560, y + 32, 15, selected ? '#5a4510' : '#8fd8e8', 'right', 800);
  });

  // Controls.
  const cy = 524;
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
