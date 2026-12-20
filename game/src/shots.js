// Deterministic screenshot staging: ?shot=1..4 fixes the seed, the plane
// pose and the sortie state, paints one frame synchronously, then sets
// window.__shotReady so the capture rig knows the frame is final.

const DEG = Math.PI / 180;

function pose(G, { x, y, alt, headingDeg, roll = 0, pitch = 0.02, speed = 54, throttle = 0.66, fuel = 86, hull = 100 }) {
  Object.assign(G.plane, {
    x, y, alt, heading: headingDeg * DEG, roll, pitch, speed, throttle, fuel, hull,
    vy: 0, stalled: false, propAngle: 0.7, shake: 0,
  });
}

export function applyShot(G, shot, resetSortie) {
  G.shotMode = true;
  if (shot === 1) {
    // Cover: banking toward the gold ring, lighthouse island to port,
    // harbour village to starboard, full instrument strip lit.
    resetSortie(G, 0);
    G.mode = 'flying';
    pose(G, { x: -95, y: -905, alt: 192, headingDeg: -31, roll: -0.3, speed: 56, throttle: 0.68, fuel: 88 });
    G.state.time = 14;
    G.state.score = 260;

  } else if (shot === 2) {
    // Mid-sortie over the harbour village: combo running, parcel under
    // canopy, drop zone marked, minimap and compass readable.
    resetSortie(G, 0);
    G.mode = 'flying';
    pose(G, { x: 312, y: -578, alt: 198, headingDeg: 40, roll: 0.3, speed: 58, throttle: 0.7, fuel: 64 });
    G.state.time = 52;
    G.state.ringIndex = 3;
    G.state.ringsHit = 3;
    G.state.combo = 4;
    G.state.bestCombo = 4;
    G.state.score = 2140;
    G.world.rings.forEach((ring, i) => { ring.done = i < 3; });
    G.state.parcels.push({
      x: 478, y: -428, alt: 122, vx: 8, vyGround: 12, vy: 11,
      sway: 1.2, landed: false, scored: false, born: 48,
    });
    G.state.parcelsDropped = 1;
    G.state.message = 'Parcel away - combo x4';
    G.state.messageKind = 'good';
    G.state.messageTimer = 3;
  } else if (shot === 3) {
    // Final approach to runway 36: approach lights, threshold markings,
    // glide diamond centred, landing callout showing.
    resetSortie(G, 0);
    G.mode = 'flying';
    pose(G, { x: 5, y: -2065, alt: 63, headingDeg: 1, roll: 0.05, pitch: -0.08, speed: 39, throttle: 0.36, fuel: 43 });
    G.state.time = 164;
    G.state.phase = 'approach';
    G.state.approachStage = 'final';
    G.state.ringIndex = G.world.rings.length;
    G.state.ringsHit = G.world.rings.length;
    G.state.centreHits = 3;
    G.state.bestCombo = 6;
    G.state.score = 4860;
    G.world.rings.forEach((ring) => { ring.done = true; });
  } else if (shot === 4) {
    // Title screen over the archipelago, sortie select and controls.
    resetSortie(G, 0);
    G.mode = 'title';
    pose(G, { x: -170, y: -780, alt: 208, headingDeg: 28, roll: 0.24, speed: 52, throttle: 0.62, fuel: 100 });
    G.state.time = 9;
    G.planeScreenX = 902;
    G.planeScreenY = 428;
    G.planeScale = 0.96;
  }
}
