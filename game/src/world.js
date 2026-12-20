// World generation: the archipelago, its islands, village, lighthouse,
// boats, palms and the ring route for a sortie. Seeded, so every run and
// every screenshot sees the same islands.

import { DROP_ZONE, RUNWAY } from './config.js';

// Small deterministic PRNG (mulberry32) so the world is identical per seed.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Island table: centre, radii, height, and what lives there.
// y grows north. The home island sits far south with the runway on it.
const ISLAND_TABLE = [
  { name: 'home', x: 0, y: -1520, rx: 430, ry: 330, h: 16, kind: 'runway' },
  { name: 'lighthouse', x: -680, y: -520, rx: 270, ry: 220, h: 34, kind: 'lighthouse' },
  { name: 'harbour', x: 580, y: -360, rx: 400, ry: 310, h: 26, kind: 'village' },
  { name: 'palm', x: -330, y: 360, rx: 430, ry: 340, h: 44, kind: 'hills' },
  { name: 'east', x: 830, y: 520, rx: 350, ry: 280, h: 38, kind: 'hills' },
  { name: 'west', x: -930, y: 930, rx: 390, ry: 300, h: 48, kind: 'hills' },
  { name: 'middle', x: 210, y: 1120, rx: 470, ry: 360, h: 52, kind: 'hills' },
  { name: 'far-east', x: 1120, y: 1340, rx: 310, ry: 250, h: 36, kind: 'palms' },
  { name: 'far-west', x: -520, y: 1740, rx: 430, ry: 330, h: 46, kind: 'hills' },
  { name: 'far-north', x: 620, y: 1960, rx: 390, ry: 300, h: 42, kind: 'palms' },
  { name: 'speck', x: -1150, y: -60, rx: 190, ry: 150, h: 22, kind: 'palms' },
  { name: 'speck2', x: 1250, y: -620, rx: 230, ry: 180, h: 24, kind: 'palms' },
];

// Hazy silhouettes on the horizon, never reached, purely for depth.
const DISTANT_TABLE = [
  { x: -2600, y: 2600, rx: 1500, ry: 500, h: 260 },
  { x: 900, y: 3400, rx: 1900, ry: 560, h: 320 },
  { x: 3200, y: 1400, rx: 1300, ry: 460, h: 240 },
  { x: -3400, y: 700, rx: 1200, ry: 420, h: 210 },
  { x: 2600, y: -1800, rx: 1400, ry: 480, h: 230 },
  { x: -2800, y: -1600, rx: 1300, ry: 440, h: 200 },
];

function scatterPalms(rng, island, count) {
  const palms = [];
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const d = 0.25 + rng() * 0.62;
    palms.push({
      x: island.x + Math.cos(a) * island.rx * d,
      y: island.y + Math.sin(a) * island.ry * d,
      lean: (rng() - 0.5) * 0.5,
      size: 13 + rng() * 9,
      phase: rng() * Math.PI * 2,
    });
  }
  return palms;
}

function buildVillage(rng, island) {
  const houses = [];
  // Reject candidates that would overlap a neighbour: a planned village,
  // not houses poured onto the same plot.
  const clear = (x, y, w) => houses.every((h) => Math.hypot(h.x - x, h.y - y) > (h.w + w) * 0.78 + 10);
  const add = (x, y) => {
    const w = 23 + rng() * 11;
    if (!clear(x, y, w)) return;
    houses.push({
      x, y, w,
      h: 15 + rng() * 9,
      lit: rng() > 0.35,
      tone: rng(),
      roofTone: rng(),
      chimney: rng() > 0.45,
      doorSide: rng() > 0.5 ? 1 : -1,
    });
  };
  // Two loose streets curving around the harbour bay on the west shore.
  for (let i = 0; i < 40 && houses.length < 24; i++) {
    const row = i % 2;
    const t = Math.floor(i / 2) / 12;
    const a = -2.25 + t * 1.9;
    const d = 0.52 + row * 0.2 + rng() * 0.05;
    add(
      island.x + Math.cos(a) * island.rx * d + (rng() - 0.5) * 22,
      island.y + Math.sin(a) * island.ry * d + (rng() - 0.5) * 22,
    );
  }
  // A few houses inland near the drop zone, clear of the target circle.
  for (let i = 0; i < 24 && houses.length < 32; i++) {
    const x = DROP_ZONE.x + (rng() - 0.5) * 300;
    const y = DROP_ZONE.y + (rng() - 0.5) * 230;
    if (Math.hypot(x - DROP_ZONE.x, y - DROP_ZONE.y) < 55) continue;
    add(x, y);
  }
  return houses;
}

// The harbour street the shore houses front onto, for the road ribbon.
function villageRoad(island) {
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const a = -2.3 + (i / 24) * 2.0;
    pts.push({
      x: island.x + Math.cos(a) * island.rx * 0.62,
      y: island.y + Math.sin(a) * island.ry * 0.62,
    });
  }
  return pts;
}

function buildBoats(rng) {
  const boats = [];
  const anchors = [
    [250, -560], [330, -430], [180, -300], [-420, -760], [-980, -300],
    [980, 120], [-120, 760], [760, 900], [-640, 1280], [1240, 760],
    [-380, -1180], [420, -1150],
  ];
  for (const [x, y] of anchors) {
    boats.push({ x: x + (rng() - 0.5) * 60, y: y + (rng() - 0.5) * 60, heading: rng() * Math.PI * 2, size: 15 + rng() * 8, phase: rng() * 6 });
  }
  return boats;
}


// Coastal town density: a downtown cluster plus low blocks on the harbour
// island, laid on a loose street grid so it reads as a planned town.
function buildCity(rng, island) {
  const buildings = [];
  const streets = [];
  // East-west avenues and north-south streets across the town flat.
  for (let i = 0; i < 5; i++) {
    const y = island.y - 150 + i * 72;
    streets.push([{ x: island.x - 300, y }, { x: island.x + 300, y: y + (i % 2 ? 14 : -10) }]);
  }
  for (let i = 0; i < 6; i++) {
    const x = island.x - 275 + i * 108;
    streets.push([{ x, y: island.y - 185 }, { x: x + (i % 2 ? -16 : 12), y: island.y + 185 }]);
  }
  for (let gx = 0; gx < 11; gx++) {
    for (let gy = 0; gy < 7; gy++) {
      const x = island.x - 300 + gx * 58 + (rng() - 0.5) * 16;
      const y = island.y - 168 + gy * 54 + (rng() - 0.5) * 14;
      const dx = (x - island.x) / island.rx;
      const dy = (y - island.y) / island.ry;
      if (dx * dx + dy * dy > 0.72) continue;
      if (Math.hypot(x - DROP_ZONE.x, y - DROP_ZONE.y) < 95) continue;
      if (rng() < 0.22) continue; // gaps: yards, parking, palms
      // Taller near the downtown core west of the drop zone.
      const core = Math.max(0, 1 - Math.hypot(x - (island.x - 90), y - (island.y + 10)) / 330);
      buildings.push({
        x, y,
        w: 26 + rng() * 20,
        h: 16 + rng() * 22 + core * core * (46 + rng() * 52),
        tone: rng(), lit: rng(),
        tower: core > 0.55 && rng() > 0.45,
      });
    }
  }
  return { buildings, streets };
}

// Cars cruise the town streets and the harbour road; position is a pure
// function of time in the renderer, so no per-frame state lives here.
function buildCars(rng) {
  const colours = ['#e8e8ec', '#c22e2e', '#2456c8', '#f2b01e', '#20242c', '#7ac74f', '#e86aa8', '#18a8b8'];
  const cars = [];
  for (let i = 0; i < 30; i++) {
    cars.push({
      street: Math.floor(rng() * 11), // 0-10 town streets, 11 = harbour road
      offset: rng(), speed: 0.008 + rng() * 0.014,
      dir: rng() > 0.5 ? 1 : -1, lane: rng() > 0.5 ? 4 : -4,
      colour: colours[Math.floor(rng() * colours.length)],
    });
  }
  return cars;
}

// Broadleaf tree clusters scattered over every island for ground texture.
function scatterTrees(rng, islands) {
  const trees = [];
  for (const island of islands) {
    const count = island.kind === 'village' ? 46 : 70;
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * 0.82;
      trees.push({
        x: island.x + Math.cos(a) * island.rx * d,
        y: island.y + Math.sin(a) * island.ry * d,
        size: 9 + rng() * 10, tone: rng(),
      });
    }
  }
  return trees;
}

// Build the whole world for one sortie: terrain plus its ring route.
export function buildWorld(sortie, seed = 20261220) {
  const rng = makeRng(seed);
  const islands = ISLAND_TABLE.map((t) => ({ ...t, seed: rng() * 100 }));
  const palms = [];
  for (const island of islands) {
    const count = island.kind === 'runway' ? 14 : island.kind === 'village' ? 22 : 34;
    palms.push(...scatterPalms(rng, island, count));
  }
  const harbour = islands.find((i) => i.kind === 'village');
  const houses = buildVillage(rng, harbour);
  const city = buildCity(rng, harbour);
  const cars = buildCars(rng);
  const trees = scatterTrees(rng, islands);
  const boats = buildBoats(rng);
  const lighthouse = { x: -700, y: -470, h: 74 };

  // Rings face along the route so threading one feels like a gate.
  const rings = sortie.route.map(([x, y, alt, kind], i) => {
    const prev = sortie.route[i - 1] || [0, -1080, alt];
    const next = sortie.route[i + 1] || [RUNWAY.x, RUNWAY.thresholdY, alt];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    return {
      index: i, x, y, alt, kind, r: sortie.ringRadius,
      nx: dx / len, ny: dy / len, // gate normal, along the route
      done: false, pulse: rng() * Math.PI * 2,
    };
  });

  // Clouds and birds live in a wide ring around the archipelago.
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rng() - 0.5) * 7000, y: (rng() - 0.5) * 7000 + 400,
      alt: 330 + rng() * 260, size: 130 + rng() * 240, drift: 1.5 + rng() * 2.5,
    });
  }
  const birds = [];
  for (let i = 0; i < 7; i++) {
    birds.push({ x: (rng() - 0.5) * 2400, y: rng() * 2200 - 600, alt: 210 + rng() * 90, phase: rng() * 6, speed: 7 + rng() * 4 });
  }
  // Sun glitter points on the water, recycled around the plane.
  const glitter = [];
  for (let i = 0; i < 260; i++) glitter.push({ x: (rng() - 0.5) * 3600, y: (rng() - 0.5) * 3600, tw: rng() * 6 });

  return {
    islands, distant: DISTANT_TABLE, palms, houses, boats, lighthouse,
    buildings: city.buildings, streets: city.streets, cars, trees,
    tower: { x: harbour.x - 96, y: harbour.y + 118, h: 96 },
    road: villageRoad(harbour),
    rings, clouds, birds, glitter,
    dropZone: { ...DROP_ZONE },
    runway: { ...RUNWAY },
  };
}

// Terrain height under a point: 0 over water, island profile over land,
// flat on the runway strip so a landing can actually touch down.
export function terrainHeight(world, x, y) {
  const rw = world.runway;
  if (Math.abs(x - rw.x) < rw.halfWidth + 14 && y > rw.thresholdY - 30 && y < rw.farY + 40) return 7;
  let best = 0;
  for (const island of world.islands) {
    const dx = (x - island.x) / island.rx;
    const dy = (y - island.y) / island.ry;
    const d2 = dx * dx + dy * dy;
    if (d2 < 1) {
      const h = 4 + island.h * Math.pow(1 - d2, 0.8);
      if (h > best) best = h;
    }
  }
  return best;
}

export function isOnRunway(world, x, y) {
  const rw = world.runway;
  return Math.abs(x - rw.x) <= rw.halfWidth && y >= rw.thresholdY && y <= rw.farY;
}
