// Flight model and sortie rules: throttle, pitch, bank, stall, wind,
// fuel, hull damage, ring scoring, parcel drops and landing judgement.

import { PLANE_HOME } from './config.js';
import { isOnRunway, terrainHeight } from './world.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

export function newPlane(sortie) {
  return {
    x: PLANE_HOME.x, y: PLANE_HOME.y, alt: PLANE_HOME.alt,
    heading: PLANE_HOME.heading, pitch: 0.02, roll: 0,
    speed: PLANE_HOME.speed, throttle: 0.62,
    fuel: sortie.fuel, hull: 100, vy: 0, stalled: false,
    propAngle: 0, shake: 0,
  };
}

export function newSortieState(sortie) {
  return {
    sortie, phase: 'rings', approachStage: 'gate', // gate -> final
    // rings -> approach -> landed | crashed
    ringIndex: 0, score: 0, combo: 0, comboTimer: 0, bestCombo: 0,
    ringsHit: 0, centreHits: 0, parcelsDropped: 0, parcelBonus: 0,
    time: 0, message: '', messageTimer: 0, messageKind: 'info',
    parcels: [], landingGrade: '', landingNote: '', crashReason: '',
    windGust: 0, finished: false, scrapeTimer: 0,
  };
}

function say(state, text, kind = 'info', seconds = 2.6) {
  state.message = text;
  state.messageKind = kind;
  state.messageTimer = seconds;
}

// Advance the plane one step. input: {pitch, roll, throttleDelta} each -1..1.
export function stepFlight(G, input, dt) {
  const p = G.plane;
  const st = G.state;
  st.time += dt;
  if (st.messageTimer > 0) st.messageTimer -= dt;
  if (st.scrapeTimer > 0) st.scrapeTimer -= dt;
  if (st.comboTimer > 0) {
    st.comboTimer -= dt;
    if (st.comboTimer <= 0) st.combo = 0;
  }

  // Throttle lever: Shift/Ctrl or R/F style deltas arrive pre-scaled.
  p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const enginePower = p.fuel > 0 ? p.throttle : 0;

  // Pitch and roll ease toward the pilot's ask; the plane has inertia.
  const pitchAsk = clamp(input.pitch, -1, 1) * 0.38;
  const rollAsk = clamp(input.roll, -1, 1) * 0.86;
  p.pitch = lerp(p.pitch, pitchAsk, 1 - Math.exp(-dt * 2.6));
  p.roll = lerp(p.roll, rollAsk, 1 - Math.exp(-dt * 3.2));

  // Airspeed: engine pulls toward a throttle speed, gravity trades with pitch.
  const targetSpeed = 20 + enginePower * 58;
  // Drag grows with speed, so acceleration is brisk low and lazy high.
  p.speed += (targetSpeed - p.speed) * dt * (0.5 - clamp(p.speed / 220, 0, 0.24));
  p.speed -= Math.sin(p.pitch) * 26 * dt;
  p.speed = clamp(p.speed, 8, 96);

  // Stall: too slow with the nose high, lift goes and the nose drops.
  p.stalled = p.speed < 28 && p.pitch > -0.05;
  if (p.stalled) {
    p.pitch = lerp(p.pitch, -0.34, dt * 1.8);
    if (st.messageTimer <= 0) say(st, 'STALL - nose down, add throttle', 'warn', 1.2);
  }

  // Bank turns the plane; a slow plane turns sluggishly.
  p.heading += Math.sin(p.roll) * 0.52 * dt * clamp(52 / Math.max(p.speed, 20), 0.55, 1.5);

  // Wind: a steady crosswind plus gusts on the harder sorties.
  st.windGust = Math.sin(st.time * 0.7) * 0.6 + Math.sin(st.time * 1.9) * 0.4;
  const windX = st.sortie.wind * (0.8 + st.windGust * 0.55);
  const windY = st.sortie.wind * 0.25 * Math.sin(st.time * 0.4);

  const prev = { x: p.x, y: p.y, alt: p.alt };
  const vx = Math.sin(p.heading) * p.speed * Math.cos(p.pitch) + windX;
  const vyGround = Math.cos(p.heading) * p.speed * Math.cos(p.pitch) + windY;
  // Lift roughly balances weight at cruise, so hands-off flight holds
  // altitude instead of climbing; slow flight sinks, fast flight floats.
  const lift = p.stalled ? -11 : clamp((p.speed - 34) * 0.11, -2.6, 2.4);
  p.vy = Math.sin(p.pitch) * p.speed - 2.3 + lift;
  if (p.alt > 540) p.vy -= (p.alt - 540) * 0.06; // soft ceiling, no hard stop
  p.x += vx * dt;
  p.y += vyGround * dt;
  p.alt += p.vy * dt;
  p.alt = Math.min(p.alt, 640);
  p.propAngle += dt * (6 + enginePower * 46);
  p.shake = Math.max(0, p.shake - dt * 2.2);

  // Fuel burns with throttle; an empty tank means a glide and a decision.
  if (p.fuel > 0) {
    p.fuel = Math.max(0, p.fuel - dt * (0.14 + enginePower * 0.5));
    if (p.fuel === 0) say(st, 'TANK EMPTY - glide for a green ring or home', 'warn', 4);
  }

  // Approach staging: via the gate south of the strip, then final.
  // Overshooting the far end sends the pilot back around to the gate.
  if (st.phase === 'approach') {
    const rw = G.world.runway;
    const gateY = rw.thresholdY - 780;
    if (st.approachStage === 'gate') {
      if (Math.hypot(p.x - rw.x, p.y - gateY) < 300) st.approachStage = 'final';
    } else if (p.y > rw.farY + 320) {
      st.approachStage = 'gate';
      say(st, 'Overshot. Back around via the approach gate.', 'warn', 4);
    }
  }

  updateParcels(G, dt);
  checkRingGate(G, prev);
  checkGroundContact(G);
}

function updateParcels(G, dt) {
  const st = G.state;
  for (const parcel of st.parcels) {
    if (parcel.landed) continue;
    parcel.vy = Math.min(parcel.vy + 22 * dt, 15); // parachute caps the fall
    parcel.alt -= parcel.vy * dt;
    parcel.x += parcel.vx * dt;
    parcel.y += parcel.vyGround * dt;
    parcel.vx *= 1 - dt * 0.24;
    parcel.vyGround *= 1 - dt * 0.24;
    parcel.sway += dt * 2.4;
    if (parcel.alt <= terrainHeight(G.world, parcel.x, parcel.y) + 2) {
      parcel.landed = true;
      const dz = G.world.dropZone;
      const dist = Math.hypot(parcel.x - dz.x, parcel.y - dz.y);
      if (dist <= dz.r && !parcel.scored) {
        parcel.scored = true;
        const bonus = Math.round(600 * (1 - dist / dz.r) + 200);
        st.score += bonus;
        st.parcelBonus += bonus;
        say(st, `Parcel delivered +${bonus}`, 'good', 3);
        G.audio.jingle();
      } else if (!parcel.scored) {
        say(st, 'Parcel in the drink. Closer to the village next time.', 'warn', 3);
        G.audio.splash();
      }
    }
  }
  st.parcels = st.parcels.filter((parcel) => !parcel.landed || st.time - parcel.born < 14);
}

// Drop a parcel from the belly hatch. One bonus per sortie keeps it honest,
// but a miss can be retried while parcels remain.
export function dropParcel(G) {
  const st = G.state;
  if (st.phase !== 'rings' && st.phase !== 'approach') return;
  if (st.parcelsDropped >= 3) { say(st, 'No parcels left in the hold', 'warn', 2); return; }
  const p = G.plane;
  st.parcelsDropped += 1;
  st.parcels.push({
    x: p.x, y: p.y, alt: p.alt - 4,
    vx: Math.sin(p.heading) * p.speed * 0.8,
    vyGround: Math.cos(p.heading) * p.speed * 0.8,
    vy: 2, sway: 0, landed: false, scored: false, born: st.time,
  });
  G.audio.whistle();
  say(st, 'Parcel away', 'info', 1.6);
}

// A ring counts when the plane crosses its gate plane inside the rim.
function checkRingGate(G, prev) {
  const st = G.state;
  if (st.phase !== 'rings') return;
  const ring = G.world.rings[st.ringIndex];
  if (!ring) return;
  const p = G.plane;
  const before = (prev.x - ring.x) * ring.nx + (prev.y - ring.y) * ring.ny;
  const after = (p.x - ring.x) * ring.nx + (p.y - ring.y) * ring.ny;
  if (before === 0 || Math.sign(before) === Math.sign(after)) return;
  // Lateral offset at the crossing moment, in the gate plane.
  const t = Math.abs(before) / (Math.abs(before) + Math.abs(after));
  const cx = lerp(prev.x, p.x, t);
  const cy = lerp(prev.y, p.y, t);
  const calt = lerp(prev.alt, p.alt, t);
  const lateral = Math.hypot(cx - ring.x, cy - ring.y, (calt - ring.alt) * 1.0);
  // Remove the along-route part: only the offset inside the gate counts.
  const along = (cx - ring.x) * ring.nx + (cy - ring.y) * ring.ny;
  const inside = Math.sqrt(Math.max(0, lateral * lateral - along * along));

  if (inside <= ring.r) {
    ring.done = true;
    st.ringsHit += 1;
    st.combo += 1;
    st.bestCombo = Math.max(st.bestCombo, st.combo);
    st.comboTimer = 14;
    const centre = inside < ring.r * 0.38;
    if (centre) st.centreHits += 1;
    const base = centre ? 420 : 260;
    const gained = base + (st.combo - 1) * 60;
    st.score += gained;
    if (ring.kind === 'fuel') {
      p.fuel = Math.min(100, p.fuel + 26);
      say(st, `Fuel ring +26 tank, +${gained} pts`, 'good', 3);
    } else {
      say(st, centre ? `Dead centre +${gained} pts` : `Ring ${ring.index + 1} +${gained} pts`, 'good', 2.6);
    }
    G.audio.chime(st.combo);
    st.ringIndex += 1;
    if (st.ringIndex >= G.world.rings.length) {
      st.phase = 'approach';
      say(st, 'All rings done. Bring her home to the strip.', 'good', 5);
      G.audio.jingle();
    }
  } else if (inside <= ring.r * 1.7) {
    say(st, 'So close. Loop back through the gold ring.', 'warn', 2.6);
    st.combo = 0;
  }
}

// Terrain and water contact: gentle is a scrape, fast is a crash,
// and the runway in the approach phase is a landing to be graded.
function checkGroundContact(G) {
  const p = G.plane;
  const st = G.state;
  if (st.phase === 'landed' || st.phase === 'crashed') return;
  let ground = terrainHeight(G.world, p.x, p.y);
  // Houses and the lighthouse are solid: their roofs are the ground there.
  for (const h of G.world.houses) {
    if (Math.abs(h.x - p.x) < h.w * 0.62 && Math.abs(h.y - p.y) < h.w * 0.62) {
      ground = Math.max(ground, terrainHeight(G.world, h.x, h.y) + h.h + h.h * 0.5);
    }
  }
  const lh = G.world.lighthouse;
  if (Math.hypot(lh.x - p.x, lh.y - p.y) < 17) {
    ground = Math.max(ground, terrainHeight(G.world, lh.x, lh.y) + lh.h);
  }
  if (p.alt > ground + 2.5) return;

  const onStrip = isOnRunway(G.world, p.x, p.y);
  const headingDeg = ((p.heading * 180) / Math.PI % 360 + 360) % 360; // 0 = north
  const headingErr = Math.min(headingDeg, 360 - headingDeg);
  const aligned = headingErr < 22;

  if (st.phase === 'approach' && onStrip) {
    judgeLanding(G, aligned);
    return;
  }
  if (p.vy < -11 || (ground > 3 && p.speed > 58 && p.vy < -6)) {
    crash(G, ground > 3 ? 'You flew into the island.' : 'You hit the water hard.');
    return;
  }
  // A scrape: hull pays once per contact, the plane bounces back up.
  if (st.scrapeTimer > 0) { p.alt = ground + 7; return; }
  st.scrapeTimer = 1.4;
  const damage = ground > 3 ? 11 : 6;
  p.hull = Math.max(0, p.hull - damage);
  p.alt = ground + 9;
  p.pitch = Math.max(p.pitch, 0.1);
  p.speed = Math.max(p.speed - 9, 24);
  p.shake = 1;
  G.audio.thud();
  if (p.hull <= 0) { crash(G, 'The hull gave up. She is going down.'); return; }
  say(st, ground > 3 ? `Scraped the island. Hull ${Math.round(p.hull)}%` : `Floats kissed the water. Hull ${Math.round(p.hull)}%`, 'warn', 3);
}

function judgeLanding(G, aligned) {
  const p = G.plane;
  const st = G.state;
  const descent = -p.vy;
  let grade;
  let note;
  if (descent > 12 || !aligned) {
    grade = 'Crash';
    note = !aligned ? 'Sideways onto the strip. The floats folded.' : 'Dropped her in from too high.';
    crash(G, note);
    st.landingGrade = grade;
    return;
  } else if (descent <= 3.2 && Math.abs(p.x - G.world.runway.x) < 12) {
    grade = 'Smooth';
    note = 'Greased it. The harbourmaster applauds.';
    st.score += 900;
  } else if (descent <= 6.5) {
    grade = 'Firm';
    note = 'Firm but honest. Parcels intact.';
    st.score += 550;
  } else {
    grade = 'Hard';
    note = 'Hard arrival. Check the floats for dents.';
    st.score += 250;
    p.hull = Math.max(0, p.hull - 18);
  }
  // Time and hull bonuses close the sortie out.
  st.score += Math.round(p.hull * 4);
  st.score += Math.max(0, Math.round(900 - st.time * 3));
  st.landingGrade = grade;
  st.landingNote = note;
  st.phase = 'landed';
  st.finished = true;
  p.alt = terrainHeight(G.world, p.x, p.y) + 2.5;
  G.audio.jingle();
}

function crash(G, reason) {
  const st = G.state;
  st.phase = 'crashed';
  st.crashReason = reason;
  st.finished = true;
  G.plane.hull = 0;
  G.plane.shake = 1.4;
  G.audio.thud();
  G.audio.splash();
}

// Letter grade against the sortie par score.
export function letterGrade(state) {
  const ratio = state.score / state.sortie.par;
  if (state.phase === 'crashed') return 'F';
  if (ratio >= 1.15) return 'S';
  if (ratio >= 0.95) return 'A';
  if (ratio >= 0.78) return 'B';
  if (ratio >= 0.58) return 'C';
  if (ratio >= 0.4) return 'D';
  return 'F';
}

// Glide-slope error for the approach diamond: positive means too high.
export function glideError(G) {
  const p = G.plane;
  const rw = G.world.runway;
  const distToThreshold = Math.max(0, rw.thresholdY - p.y);
  const idealAlt = 9 + distToThreshold * 0.16;
  return { dist: distToThreshold, error: p.alt - idealAlt, idealAlt };
}

// Bearing and distance to the current objective, for the HUD arrow.
export function objective(G) {
  const st = G.state;
  const p = G.plane;
  let tx;
  let ty;
  let talt;
  let label;
  if (st.phase === 'rings') {
    const ring = G.world.rings[st.ringIndex];
    tx = ring.x; ty = ring.y; talt = ring.alt;
    label = ring.kind === 'fuel' ? 'FUEL RING' : `RING ${ring.index + 1}`;
  } else if (st.approachStage === 'gate') {
    // Still north of the strip: route via the approach gate to the south
    // so the final leg lines up on runway 36 instead of arriving backwards.
    tx = G.world.runway.x; ty = G.world.runway.thresholdY - 780; talt = 135;
    label = 'APPROACH GATE';
  } else {
    tx = G.world.runway.x; ty = G.world.runway.thresholdY; talt = 12;
    label = 'HOME STRIP';
  }
  const dx = tx - p.x;
  const dy = ty - p.y;
  const dist = Math.hypot(dx, dy);
  const bearing = Math.atan2(dx, dy);
  let rel = bearing - p.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  return { dist, relBearing: rel, altDiff: talt - p.alt, label };
}
